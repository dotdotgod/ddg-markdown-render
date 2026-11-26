// Local demo only: x-example-user is client controlled, not credential authentication.
package main

import (
	"bytes"
	"context"
	"errors"
	"flag"
	"fmt"
	"html/template"
	"io"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	markdown "ddg.local/markdown-render"
)

type grantKey struct{}
type stateKey struct{}
type grant struct{ user string }
type requestState struct {
	writer             http.ResponseWriter
	loads, html, hooks int
}
type pageData struct {
	Title, Description, Query string
	state                     *requestState
}

var page = template.Must(template.New("page").Parse(`<!doctype html><html><head><title>{{.Title}}</title></head><body><h1>{{.Title}}</h1><p>{{.Description}}</p><p>Query: {{.Query}}</p></body></html>`))

func response(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Header: http.Header{"Content-Type": {"text/plain; charset=utf-8"}, "Content-Length": {strconv.Itoa(len(body))}}, Body: io.NopCloser(strings.NewReader(body)), ContentLength: int64(len(body))}
}
func state(r *http.Request) *requestState { return r.Context().Value(stateKey{}).(*requestState) }
func load(r *http.Request, _ any) (pageData, *http.Response, error) {
	s := state(r)
	s.loads++
	s.writer.Header().Set("X-Loads", strconv.Itoa(s.loads))
	if r.URL.Path == "/error" {
		return pageData{}, nil, errors.New("SECRET loader")
	}
	if r.URL.Path == "/panic" {
		panic("SECRET panic")
	}
	if slug := r.PathValue("slug"); slug != "" && slug != "hello-world" {
		return pageData{}, response(404, "Missing post"), nil
	}
	title := "Go Markdown example"
	if strings.Contains(r.URL.Path, "account") {
		g, ok := r.Context().Value(grantKey{}).(grant)
		if !ok {
			return pageData{}, response(401, "No verified grant"), nil
		}
		select {
		case <-r.Context().Done():
			return pageData{}, nil, r.Context().Err()
		case <-time.After(time.Millisecond):
		}
		title = g.user + " account"
	}
	if r.PathValue("slug") != "" {
		title = "Hello world"
	}
	return pageData{Title: title, Description: "Shared authorized data", Query: r.URL.Query().Get("q"), state: s}, nil, nil
}
func html(data pageData) (string, error) {
	data.state.html++
	data.state.writer.Header().Set("X-HTML-Renders", strconv.Itoa(data.state.html))
	var output bytes.Buffer
	err := page.Execute(&output, data)
	return output.String(), err
}
func render(data pageData) (string, error) {
	return "# " + markdown.EscapeMarkdownText(data.Title) + "\n\n" + markdown.EscapeMarkdownText(data.Description) + "\nQuery: " + markdown.EscapeMarkdownText(data.Query) + "\n", nil
}
func extra(r *http.Request) (any, *http.Response, error) {
	s := state(r)
	s.hooks++
	s.writer.Header().Set("X-View-Checks", strconv.Itoa(s.hooks))
	switch r.Header.Get("X-Example-Hook") {
	case "deny":
		denied := response(403, "Extra gate denied")
		denied.Header.Set("Vary", "Origin")
		return nil, denied, nil
	case "throw":
		return nil, nil, errors.New("SECRET authorize")
	}
	return nil, nil, nil
}
func host(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" && r.Method != "HEAD" {
			w.WriteHeader(202)
			_, _ = io.WriteString(w, "Host non-read")
			return
		}
		s := &requestState{writer: w}
		r = r.WithContext(context.WithValue(r.Context(), stateKey{}, s))
		w.Header().Set("Vary", "Cookie, cookie")
		w.Header().Set("Cache-Control", "public, max-age=999")
		w.Header().Set("CDN-Cache-Control", "public, max-age=999")
		w.Header().Set("X-Loads", "0")
		w.Header().Set("X-HTML-Renders", "0")
		w.Header().Set("X-View-Checks", "0")
		w.Header().Set("X-Host-Checks", "0")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Add("Set-Cookie", "go-demo=1; HttpOnly")
		w.Header().Add("Set-Cookie", "go-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT; HttpOnly")
		if r.URL.Path == "/host-panic" {
			w.Header().Set("Content-Encoding", "gzip")
			w.Header().Set("Content-Length", "999")
			panic("SECRET host")
		}
		if strings.Contains(r.URL.Path, "account") {
			w.Header().Set("X-Host-Checks", "1")
			user := r.Header.Get("X-Example-User")
			if user != "alice" && user != "bob" {
				w.Header().Add("Vary", "Origin")
				w.Header().Set("WWW-Authenticate", `Example realm="local-demo"`)
				w.Header().Add("Set-Cookie", "denied=1; HttpOnly")
				w.WriteHeader(401)
				_, _ = io.WriteString(w, "Host denied")
				return
			}
			if r.Header.Get("X-Example-Resource") == "deny" {
				w.WriteHeader(403)
				_, _ = io.WriteString(w, "Resource denied")
				return
			}
			r = r.WithContext(context.WithValue(r.Context(), grantKey{}, grant{user}))
		}
		next.ServeHTTP(w, r)
	})
}

// NewHost explicitly registers documents; API/assets/unregistered routes are ordinary host handlers.
func NewHost() http.Handler {
	mux := http.NewServeMux()
	register := func(path string, htmlOnly, gated, wildcard bool) {
		view := markdown.View[pageData, any]{Vary: []string{"X-Example"}, Load: load, HTML: html, Markdown: render}
		if htmlOnly {
			view.Markdown = nil
		}
		if gated {
			view.Authorize = extra
		}
		if wildcard {
			view.Vary = []string{"*"}
		}
		mux.Handle(path, markdown.Document(view.Vary, host(markdown.NewHandler(view))))
	}
	for _, path := range []string{"/{$}", "/posts/{slug}", "/host-account", "/error", "/panic", "/host-panic"} {
		register(path, false, false, false)
	}
	register("/account", false, true, false)
	register("/html-only", true, false, false)
	register("/wildcard", false, false, true)
	mux.HandleFunc("/api/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"ok":true}`)
	})
	mux.HandleFunc("/api/echo", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"host":true}`)
	})
	mux.HandleFunc("/robots.txt", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		_, _ = io.WriteString(w, "User-agent: *\n")
	})
	mux.HandleFunc("/unregistered", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = io.WriteString(w, "<h1>Unregistered host</h1>")
	})
	return mux
}
func main() {
	address := flag.String("listen", "127.0.0.1:0", "loopback development address")
	flag.Parse()
	listener, err := net.Listen("tcp", *address)
	if err != nil {
		panic(err)
	}
	server := &http.Server{Handler: NewHost(), ReadHeaderTimeout: 5 * time.Second}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = server.Shutdown(shutdown)
	}()
	fmt.Println("Listening on http://" + listener.Addr().String())
	if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		panic(err)
	}
}
