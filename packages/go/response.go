package markdownrender

import (
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
)

// VaryAccept merges trusted field names with existing response Vary values.
// Invalid declarations return an error without changing the response headers.
func VaryAccept(headers http.Header, additional ...string) error {
	for _, field := range additional {
		if !token.MatchString(field) {
			return fmt.Errorf("invalid Vary field name")
		}
	}
	fields := headerValues(headers, "Vary")
	fields = append(fields, "Accept")
	fields = append(fields, additional...)
	seen, values := map[string]bool{}, []string{}
	for _, line := range fields {
		for _, field := range strings.Split(line, ",") {
			field = strings.TrimSpace(field)
			if field == "*" {
				deleteHeader(headers, "Vary")
				headers.Set("Vary", "*")
				return nil
			}
			if field != "" && !seen[strings.ToLower(field)] {
				seen[strings.ToLower(field)] = true
				values = append(values, field)
			}
		}
	}
	deleteHeader(headers, "Vary")
	headers.Set("Vary", strings.Join(values, ", "))
	return nil
}

// Header is an exported map; host code can use non-canonical field keys directly.
func headerValues(headers http.Header, name string) []string {
	var values []string
	for key, fields := range headers {
		if strings.EqualFold(key, name) {
			values = append(values, fields...)
		}
	}
	return values
}

func deleteHeader(headers http.Header, name string) {
	for key := range headers {
		if strings.EqualFold(key, name) {
			delete(headers, key)
		}
	}
}

type policyWriter struct {
	http.ResponseWriter
	vary      []string
	committed bool
}

func (w *policyWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }

func (w *policyWriter) finalize() {
	_ = VaryAccept(w.Header(), w.vary...)
	for _, name := range []string{"Cache-Control", "CDN-Cache-Control", "Cloudflare-CDN-Cache-Control"} {
		deleteHeader(w.Header(), name)
		value := "no-store"
		if name == "Cache-Control" {
			value = "private, no-store"
		}
		w.Header().Set(name, value)
	}
}

func (w *policyWriter) WriteHeader(status int) {
	if w.committed {
		return
	}
	w.finalize()
	// 1xx (except upgrades, which are unsupported documents) is not a final commitment.
	if status >= 200 || status == http.StatusSwitchingProtocols {
		w.committed = true
	}
	w.ResponseWriter.WriteHeader(status)
}

func (w *policyWriter) Write(body []byte) (int, error) {
	if !w.committed {
		w.finalize()
		w.committed = true
	}
	// Let net/http perform implicit 200, sniffing, length inference and HEAD suppression.
	return w.ResponseWriter.Write(body)
}

// FlushError is discovered by ResponseController before Unwrap, so flushing cannot
// bypass finalization. The underlying error (including ErrNotSupported) is retained.
func (w *policyWriter) FlushError() error {
	if !w.committed {
		w.WriteHeader(http.StatusOK)
	}
	return http.NewResponseController(w.ResponseWriter).Flush()
}

type flushWriter struct{ *policyWriter }

func (w flushWriter) Flush() { _ = w.FlushError() }

// Document wraps a registered route's ENTIRE host policy, including early denials.
// It snapshots/validates vary and panics on invalid trusted configuration.
// Only GET/HEAD receive document policy; other methods pass through untouched.
// It streams without collecting bodies. Use ResponseController for optional capabilities.
func Document(vary []string, next http.Handler) http.Handler {
	fields := append([]string(nil), vary...)
	if err := VaryAccept(http.Header{}, fields...); err != nil {
		panic(err)
	}
	if next == nil {
		panic("document handler is nil")
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			next.ServeHTTP(w, r)
			return
		}
		wrapped := &policyWriter{ResponseWriter: w, vary: fields}
		defer func() {
			if recovered := recover(); recovered != nil {
				if recovered == http.ErrAbortHandler || wrapped.committed {
					panic(recovered)
				}
				writeError(wrapped, r, http.StatusInternalServerError)
			}
		}()
		var writer http.ResponseWriter = wrapped
		if _, ok := w.(http.Flusher); ok {
			writer = flushWriter{wrapped}
		}
		next.ServeHTTP(writer, r)
		if !wrapped.committed {
			wrapped.WriteHeader(http.StatusOK)
		}
	})
}

func writeError(w http.ResponseWriter, r *http.Request, status int) {
	for _, name := range []string{"Content-Length", "Content-Encoding", "Transfer-Encoding", "ETag", "Last-Modified", "Content-Range", "Accept-Ranges", "Content-MD5", "Digest"} {
		deleteHeader(w.Header(), name)
	}
	writeString(w, r, status, "text/plain; charset=utf-8", http.StatusText(status))
}

func writeString(w http.ResponseWriter, r *http.Request, status int, contentType, body string) {
	deleteHeader(w.Header(), "Content-Type")
	deleteHeader(w.Header(), "Content-Length")
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Length", strconv.Itoa(len(body)))
	w.WriteHeader(status)
	if r.Method != http.MethodHead {
		_, _ = io.WriteString(w, body)
	}
}

func writeResponse(w http.ResponseWriter, r *http.Request, response *http.Response) {
	if response.Body != nil {
		defer response.Body.Close()
	}
	for name, values := range response.Header {
		if strings.EqualFold(name, "Vary") || strings.EqualFold(name, "Set-Cookie") {
			for _, value := range values {
				w.Header().Add(name, value)
			}
		} else {
			w.Header()[http.CanonicalHeaderKey(name)] = append([]string(nil), values...)
		}
	}
	if w.Header().Get("Content-Type") == "" && response.StatusCode != 204 && response.StatusCode != 304 {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	}
	w.WriteHeader(response.StatusCode)
	if response.Body != nil {
		// As with ordinary net/http handlers, execute the GET writes for HEAD and
		// leave wire suppression/sniffing/length inference to the real server.
		if _, err := io.Copy(w, response.Body); err != nil {
			panic(http.ErrAbortHandler)
		}
	}
}
