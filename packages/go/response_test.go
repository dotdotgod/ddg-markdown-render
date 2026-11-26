package markdownrender

import (
	"bytes"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

var zeroTime time.Time

type bareWriter struct {
	header http.Header
	status int
	body   bytes.Buffer
	err    error
}

func (w *bareWriter) Header() http.Header {
	if w.header == nil {
		w.header = http.Header{}
	}
	return w.header
}
func (w *bareWriter) WriteHeader(status int) { w.status = status }
func (w *bareWriter) Write(body []byte) (int, error) {
	if w.err != nil {
		return 0, w.err
	}
	if w.status == 0 {
		w.status = 200
	}
	return w.body.Write(body)
}

type trackedBody struct {
	closed bool
	fail   bool
}

func (b *trackedBody) Read(p []byte) (int, error) {
	if b.fail {
		return 0, errors.New("copy failed")
	}
	return 0, io.EOF
}
func (b *trackedBody) Close() error { b.closed = true; return nil }

func TestWriterCapabilitiesAndErrors(t *testing.T) {
	bare := &bareWriter{err: errors.New("write failed")}
	Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := w.(http.Flusher); ok {
			t.Fatal("fake flusher")
		}
		if _, ok := w.(http.Hijacker); ok {
			t.Fatal("fake hijacker")
		}
		if _, ok := w.(io.ReaderFrom); ok {
			t.Fatal("fake ReaderFrom")
		}
		if _, ok := w.(interface{ Unwrap() http.ResponseWriter }); !ok {
			t.Fatal("missing unwrap")
		}
		if !errors.Is(http.NewResponseController(w).SetWriteDeadline(zeroTime), http.ErrNotSupported) {
			t.Fatal("deadline support")
		}
		if _, err := w.Write([]byte("body")); err != bare.err {
			t.Fatal("lost write error", err)
		}
	})).ServeHTTP(bare, req("text/html"))
	bare = &bareWriter{}
	Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !errors.Is(http.NewResponseController(w).Flush(), http.ErrNotSupported) {
			t.Fatal("flush support")
		}
	})).ServeHTTP(bare, req("text/html"))
	if bare.Header().Get("Vary") != "Accept" || bare.status != 200 {
		t.Fatal(bare)
	}
	recorder := httptest.NewRecorder()
	Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := w.(http.Flusher); !ok {
			t.Fatal("lost actual Flusher")
		}
		if err := http.NewResponseController(w).Flush(); err != nil {
			t.Fatal(err)
		}
	})).ServeHTTP(recorder, req("text/html"))
	if !recorder.Flushed || recorder.Result().Header.Get("Vary") != "Accept" {
		t.Fatal(recorder)
	}
}

func TestPanicCommitBoundary(t *testing.T) {
	for _, mode := range []string{"before", "write", "flush", "abort"} {
		t.Run(mode, func(t *testing.T) {
			w := httptest.NewRecorder()
			handler := Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Length", "999")
				w.Header().Set("ETag", "old")
				if mode == "write" {
					_, _ = io.WriteString(w, "partial")
				}
				if mode == "flush" {
					_ = http.NewResponseController(w).Flush()
				}
				if mode == "abort" {
					panic(http.ErrAbortHandler)
				}
				panic("SECRET")
			}))
			var recovered any
			func() { defer func() { recovered = recover() }(); handler.ServeHTTP(w, req("text/html")) }()
			if mode == "before" {
				if recovered != nil || w.Code != 500 || w.Body.String() != "Internal Server Error" || w.Header().Get("ETag") != "" {
					t.Fatal(recovered, w)
				}
			} else if recovered == nil || w.Code != 200 {
				t.Fatal("postcommit panic swallowed", recovered, w.Code)
			}
		})
	}
}
func TestResponseCloseAndCopyFailure(t *testing.T) {
	for _, fail := range []bool{false, true} {
		for _, method := range []string{"GET", "HEAD"} {
			body := &trackedBody{fail: fail}
			view := basic()
			view.Authorize = func(*http.Request) (any, *http.Response, error) {
				return nil, &http.Response{StatusCode: 401, Header: http.Header{"Set-Cookie": {"a=1", "b=2"}, "WWW-Authenticate": {"Example"}}, Body: body}, nil
			}
			r := req("text/markdown")
			r.Method = method
			w := httptest.NewRecorder()
			var recovered any
			func() { defer func() { recovered = recover() }(); NewHandler(view).ServeHTTP(w, r) }()
			if !body.closed || fail && recovered != http.ErrAbortHandler || !fail && recovered != nil {
				t.Fatal(method, fail, recovered, body.closed)
			}
			if len(w.Header().Values("Set-Cookie")) != 2 {
				t.Fatal(w.Header())
			}
		}
	}
}
func TestInformationalRepeatedAndEmptyDefault(t *testing.T) {
	// A recorder does not model multiple informational responses; use a purpose-built writer here.
	w := &statusWriter{bareWriter: bareWriter{}}
	Document([]string{"X-Trusted"}, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(103)
		w.Header().Set("Vary", "Origin")
		w.WriteHeader(201)
		w.WriteHeader(500)
		_, _ = io.WriteString(w, "ok")
	})).ServeHTTP(w, req("text/html"))
	if len(w.statuses) != 2 || w.statuses[0] != 103 || w.statuses[1] != 201 {
		t.Fatal(w.statuses)
	}
	if w.Header().Get("Vary") != "Origin, Accept, X-Trusted" {
		t.Fatal(w.Header())
	}
	recorder := httptest.NewRecorder()
	Document(nil, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {})).ServeHTTP(recorder, req("text/html"))
	if recorder.Code != 200 || recorder.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatal(recorder)
	}
}

type statusWriter struct {
	bareWriter
	statuses []int
}

func (w *statusWriter) WriteHeader(status int) {
	w.statuses = append(w.statuses, status)
	w.status = status
}

func TestNativeWireHeadAndSniffing(t *testing.T) {
	cases := map[string]http.HandlerFunc{
		"implicit": func(w http.ResponseWriter, r *http.Request) { _, _ = io.WriteString(w, "<h1>hello</h1>") },
		"denial": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("WWW-Authenticate", "Example")
			w.Header().Add("Set-Cookie", "a=1")
			w.Header().Add("Set-Cookie", "b=2")
			w.WriteHeader(401)
			_, _ = io.WriteString(w, "Host denied")
		},
		"nil-type": func(w http.ResponseWriter, r *http.Request) {
			w.Header()["Content-Type"] = nil
			_, _ = io.WriteString(w, "hello")
		},
		"empty-type": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "")
			_, _ = io.WriteString(w, "hello")
		},
		"encoded": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Encoding", "custom")
			_, _ = w.Write([]byte{1, 2, 3})
		},
		"empty-first": func(w http.ResponseWriter, r *http.Request) {
			_, _ = w.Write(nil)
			_, _ = io.WriteString(w, "<h1>hello</h1>")
		},
		"stream": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = io.Copy(w, struct{ io.Reader }{strings.NewReader("<h1>stream</h1>")})
		},
	}
	for name, handler := range cases {
		t.Run(name, func(t *testing.T) {
			native := httptest.NewServer(handler)
			defer native.Close()
			wrapped := httptest.NewServer(Document([]string{"X-Test"}, handler))
			defer wrapped.Close()
			for _, method := range []string{"GET", "HEAD"} {
				get := func(url string) *http.Response {
					r, _ := http.NewRequest(method, url, nil)
					res, err := http.DefaultClient.Do(r)
					if err != nil {
						t.Fatal(err)
					}
					data, err := io.ReadAll(res.Body)
					res.Body.Close()
					if err != nil {
						t.Fatal(err)
					}
					if method == "HEAD" && len(data) != 0 {
						t.Fatal("HEAD body")
					}
					return res
				}
				a, b := get(native.URL), get(wrapped.URL)
				if a.StatusCode != b.StatusCode {
					t.Fatal(a.StatusCode, b.StatusCode)
				}
				for _, key := range []string{"Content-Type", "Content-Length", "Content-Encoding", "WWW-Authenticate", "Set-Cookie"} {
					if strings.Join(a.Header.Values(key), "|") != strings.Join(b.Header.Values(key), "|") {
						t.Fatal(method, key, a.Header, b.Header)
					}
				}
				if b.Header.Get("Vary") != "Accept, X-Test" || b.Header.Get("Cache-Control") != "private, no-store" {
					t.Fatal(b.Header)
				}
			}
		})
	}
}
