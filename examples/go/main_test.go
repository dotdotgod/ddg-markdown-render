package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
)

func TestExampleWire(t *testing.T) {
	server := httptest.NewServer(NewHost())
	defer server.Close()
	call := func(method, path string, fields []string) *http.Response {
		t.Helper()
		conn, err := net.Dial("tcp", server.Listener.Addr().String())
		if err != nil {
			t.Fatal(err)
		}
		var request strings.Builder
		fmt.Fprintf(&request, "%s %s HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n", method, path)
		for i := 0; i < len(fields); i += 2 {
			fmt.Fprintf(&request, "%s: %s\r\n", fields[i], fields[i+1])
		}
		request.WriteString("\r\n")
		_, _ = io.WriteString(conn, request.String())
		r, err := http.ReadResponse(bufio.NewReader(conn), &http.Request{Method: method})
		if err != nil {
			conn.Close()
			t.Fatal(err)
		}
		original := r.Body
		r.Body = &wireBody{ReadCloser: original, conn: conn}
		return r
	}
	check := func(r *http.Response) {
		t.Helper()
		for _, key := range []string{"Cache-Control", "CDN-Cache-Control", "Cloudflare-CDN-Cache-Control"} {
			want := "no-store"
			if key == "Cache-Control" {
				want = "private, no-store"
			}
			if r.Header.Get(key) != want {
				t.Fatal(key, r.Header)
			}
		}
		if r.Header.Get("Vary") != "*" && !strings.Contains(strings.ToLower(r.Header.Get("Vary")), "accept") {
			t.Fatal(r.Header)
		}
	}
	data, err := os.ReadFile("../../tests/fixtures/http/accept.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []struct {
		Name        string
		Accept      *string
		HasMarkdown bool
		Expected    any
	}
	if err := json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}
	t.Run("fixtures", func(t *testing.T) {
		for _, f := range fixtures {
			t.Run(f.Name, func(t *testing.T) {
				fields := []string{}
				if f.Accept != nil {
					fields = []string{"Accept", *f.Accept}
				}
				path := "/"
				if !f.HasMarkdown {
					path = "/html-only"
				}
				r := call("GET", path, fields)
				defer r.Body.Close()
				check(r)
				status := 200
				if v, ok := f.Expected.(float64); ok {
					status = int(v)
				}
				if r.StatusCode != status {
					t.Fatal(r.StatusCode, status)
				}
				if v, ok := f.Expected.(string); ok && !strings.HasPrefix(r.Header.Get("Content-Type"), "text/"+v) {
					t.Fatal(r.Header)
				}
			})
		}
	})
	t.Run("duplicate", func(t *testing.T) {
		r := call("GET", "/", []string{"Accept", "text/html;q=0.5", "aCcEpT", "text/markdown"})
		defer r.Body.Close()
		if r.Header.Get("Content-Type") != "text/markdown; charset=utf-8" {
			t.Fatal(r.Header)
		}
	})
	t.Run("representations-and-head", func(t *testing.T) {
		for _, path := range []string{"/", "/account", "/host-account", "/posts/hello-world?q=ok", "/posts/missing", "/error", "/panic", "/host-panic", "/wildcard"} {
			for _, accept := range []string{"text/html", "text/markdown"} {
				var get *http.Response
				for _, method := range []string{"GET", "HEAD"} {
					r := call(method, path, []string{"Accept", accept, "X-Example-User", "alice", "Vary", "X-Attacker"})
					body, err := io.ReadAll(r.Body)
					r.Body.Close()
					if err != nil {
						t.Fatal(err)
					}
					check(r)
					if strings.Contains(string(body), "SECRET") {
						t.Fatal(string(body))
					}
					if method == "HEAD" {
						if len(body) != 0 || r.StatusCode != get.StatusCode {
							t.Fatal(path, r.StatusCode, len(body))
						}
						for _, key := range []string{"Vary", "Content-Type", "Content-Length", "Cache-Control", "Set-Cookie", "X-Loads", "X-HTML-Renders", "X-View-Checks"} {
							if strings.Join(r.Header.Values(key), "|") != strings.Join(get.Header.Values(key), "|") {
								t.Fatal(path, key, r.Header, get.Header)
							}
						}
					} else {
						get = r
					}
				}
			}
		}
	})
	t.Run("host-and-extra-denials", func(t *testing.T) {
		for _, path := range []string{"/account", "/host-account"} {
			for _, accept := range []string{"text/html", "text/markdown", "broken", "application/json"} {
				for _, method := range []string{"GET", "HEAD"} {
					r := call(method, path, []string{"Accept", accept})
					check(r)
					if r.StatusCode != 401 || r.Header.Get("X-Loads") != "0" || r.Header.Get("X-View-Checks") != "0" || len(r.Header.Values("Set-Cookie")) != 3 || r.Header.Get("WWW-Authenticate") == "" {
						t.Fatal(r)
					}
					r.Body.Close()
				}
			}
		}
		for _, mode := range []string{"deny", "throw"} {
			for _, accept := range []string{"text/html", "text/markdown"} {
				r := call("GET", "/account", []string{"Accept", accept, "X-Example-User", "alice", "X-Example-Hook", mode})
				defer r.Body.Close()
				want := 403
				if mode == "throw" {
					want = 500
				}
				if r.StatusCode != want || r.Header.Get("X-Loads") != "0" || r.Header.Get("X-HTML-Renders") != "0" {
					t.Fatal(r)
				}
			}
		}
	})
	t.Run("concurrent-isolation", func(t *testing.T) {
		var group sync.WaitGroup
		for i := 0; i < 24; i++ {
			group.Go(func() {
				user := "alice"
				if i%2 == 0 {
					user = "bob"
				}
				r := call("GET", "/account", []string{"Accept", "text/markdown", "X-Example-User", user})
				body, err := io.ReadAll(r.Body)
				r.Body.Close()
				if err != nil || !strings.Contains(string(body), user+" account") || r.Header.Get("X-Loads") != "1" {
					t.Error(string(body), err)
				}
			})
		}
		group.Wait()
	})
	t.Run("pass-through", func(t *testing.T) {
		for _, path := range []string{"/api/echo", "/robots.txt", "/unregistered"} {
			r := call("GET", path, []string{"Accept", "broken"})
			defer r.Body.Close()
			if r.StatusCode != 200 || r.Header.Get("Vary") != "" {
				t.Fatal(path, r)
			}
		}
		r := call("POST", "/account", []string{"Accept", "broken"})
		defer r.Body.Close()
		if r.StatusCode != 202 || r.Header.Get("Vary") != "" {
			t.Fatal(r)
		}
	})
}

type wireBody struct {
	io.ReadCloser
	conn net.Conn
}

func (b *wireBody) Close() error { defer b.conn.Close(); return b.ReadCloser.Close() }
