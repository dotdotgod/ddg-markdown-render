package markdownrender

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

type closingString struct {
	*strings.Reader
	closed bool
}

func (b *closingString) Close() error { b.closed = true; return nil }
func TestExplicitResponseWinsOverError(t *testing.T) {
	for _, stage := range []string{"authorize", "load"} {
		for _, method := range []string{"GET", "HEAD"} {
			for _, status := range []int{401, 403, 404} {
				body := &closingString{Reader: strings.NewReader("Host chosen")}
				denial := &http.Response{StatusCode: status, Header: http.Header{"Set-Cookie": {"a=1", "b=2"}, "WWW-Authenticate": {"Example"}}, Body: body}
				loads, renders := 0, 0
				view := basic()
				if stage == "authorize" {
					view.Authorize = func(*http.Request) (any, *http.Response, error) { return nil, denial, errors.New("SECRET") }
				}
				view.Load = func(*http.Request, any) (string, *http.Response, error) {
					loads++
					return "", denial, errors.New("SECRET")
				}
				view.HTML = func(string) (string, error) { renders++; return "", nil }
				view.Markdown = view.HTML
				r := req("text/markdown")
				r.Method = method
				w := httptest.NewRecorder()
				NewHandler(view).ServeHTTP(w, r)
				if w.Code != status || !body.closed || renders != 0 || stage == "authorize" && loads != 0 || w.Header().Get("WWW-Authenticate") != "Example" || len(w.Header().Values("Set-Cookie")) != 2 {
					t.Fatal(stage, method, status, w, body.closed, loads, renders)
				}
			}
		}
	}
}
func TestCaseInsensitiveOwnedHeaders(t *testing.T) {
	for _, wildcard := range []bool{false, true} {
		h := http.Header{"vary": {"Cookie"}, "VaRy": {"Origin, cookie"}, "cache-control": {"public"}, "CaChE-CoNtRoL": {"max-age=99"}, "cdn-cache-control": {"public"}, "cloudflare-cdn-cache-control": {"public"}}
		if wildcard {
			h["vArY"] = []string{"*"}
		}
		w := &bareWriter{header: h}
		Document([]string{"X-Test"}, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })).ServeHTTP(w, req("text/html"))
		if len(headerValues(h, "Cache-Control")) != 1 || h.Get("Cache-Control") != "private, no-store" || len(headerValues(h, "CDN-Cache-Control")) != 1 || h.Get("CDN-Cache-Control") != "no-store" {
			t.Fatal(h)
		}
		if wildcard && h.Get("Vary") != "*" || len(headerValues(h, "Vary")) != 1 {
			t.Fatal(h)
		}
		if !wildcard {
			fields := strings.ToLower(h.Get("Vary"))
			for _, field := range []string{"cookie", "origin", "accept", "x-test"} {
				if strings.Count(fields, field) != 1 {
					t.Fatal(h)
				}
			}
		}
	}
	w := httptest.NewRecorder()
	Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header()["content-encoding"] = []string{"gzip"}
		w.Header()["ETag"] = []string{"old"}
		w.Header()["cOnTeNt-LeNgTh"] = []string{"999"}
		panic("SECRET")
	})).ServeHTTP(w, req("text/html"))
	if w.Code != 500 || len(headerValues(w.Header(), "Content-Encoding")) != 0 || len(headerValues(w.Header(), "ETag")) != 0 || strings.Join(headerValues(w.Header(), "Content-Length"), "") != "21" {
		t.Fatal(w)
	}
}
func TestNativeCancellationAndStreamingFlush(t *testing.T) {
	started, finished := make(chan struct{}), make(chan struct{})
	view := basic()
	view.Load = func(r *http.Request, _ any) (string, *http.Response, error) {
		close(started)
		<-r.Context().Done()
		close(finished)
		return "", nil, r.Context().Err()
	}
	server := httptest.NewServer(NewHandler(view))
	defer server.Close()
	ctx, cancel := context.WithCancel(context.Background())
	r, _ := http.NewRequestWithContext(ctx, "GET", server.URL, nil)
	r.Header.Set("Accept", "text/markdown")
	done := make(chan struct{})
	go func() {
		defer close(done)
		response, _ := server.Client().Do(r)
		if response != nil {
			response.Body.Close()
		}
	}()
	<-started
	cancel()
	select {
	case <-finished:
	case <-time.After(time.Second):
		t.Fatal("loader not cancelled")
	}
	<-done
	server2 := httptest.NewServer(Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		_, _ = io.WriteString(w, "one")
		if err := http.NewResponseController(w).Flush(); err != nil {
			panic(err)
		}
		_, _ = io.WriteString(w, "two")
	})))
	defer server2.Close()
	response, err := server2.Client().Get(server2.URL)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	body, err := io.ReadAll(response.Body)
	if err != nil || string(body) != "onetwo" || response.Header.Get("Vary") != "Accept" {
		t.Fatal(response, err, string(body))
	}
}

func TestGeneratedEntityCaseVariants(t *testing.T) {
	for _, fail := range []bool{false, true} {
		view := basic()
		handler := Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header()["content-type"] = []string{"text/html"}
			w.Header()["cOnTeNt-LeNgTh"] = []string{"999"}
			if fail {
				panic("SECRET")
			}
			NewHandler(view).ServeHTTP(w, r)
		}))
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req("text/markdown"))
		want := "text/markdown; charset=utf-8"
		if fail {
			want = "text/plain; charset=utf-8"
		}
		if len(headerValues(w.Header(), "Content-Type")) != 1 || w.Header().Get("Content-Type") != want || len(headerValues(w.Header(), "Content-Length")) != 1 {
			t.Fatal(w.Header())
		}
	}
}
func TestNativeReturnedResponseHead(t *testing.T) {
	var closed atomic.Int32
	view := basic()
	view.Authorize = func(*http.Request) (any, *http.Response, error) {
		return nil, &http.Response{StatusCode: 401, Header: http.Header{"WWW-Authenticate": {"Example"}}, Body: closeCounter{Reader: strings.NewReader("Host chosen"), count: &closed}}, nil
	}
	server := httptest.NewServer(NewHandler(view))
	defer server.Close()
	var get *http.Response
	for _, method := range []string{"GET", "HEAD"} {
		r, _ := http.NewRequest(method, server.URL, nil)
		r.Header.Set("Accept", "text/markdown")
		res, err := server.Client().Do(r)
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(res.Body)
		res.Body.Close()
		if err != nil {
			t.Fatal(err)
		}
		if method == "GET" {
			get = res
		} else {
			if len(body) != 0 {
				t.Fatal("HEAD body")
			}
			for _, name := range []string{"Content-Type", "Content-Length", "WWW-Authenticate", "Vary"} {
				if res.Header.Get(name) != get.Header.Get(name) {
					t.Fatal(name, res.Header, get.Header)
				}
			}
		}
	}
	if closed.Load() != 2 {
		t.Fatal(closed.Load())
	}
}

type closeCounter struct {
	io.Reader
	count *atomic.Int32
}

func (b closeCounter) Close() error { b.count.Add(1); return nil }
