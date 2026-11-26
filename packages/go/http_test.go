package markdownrender

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestCommonFixtures(t *testing.T) {
	data, err := os.ReadFile("../../tests/fixtures/http/accept.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []struct {
		Name        string
		Accept      *string
		HasMarkdown bool
		Expected    json.RawMessage
	}
	if err := json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, f := range fixtures {
		t.Run(f.Name, func(t *testing.T) {
			var fields []string
			if f.Accept != nil {
				fields = []string{*f.Accept}
			}
			want := HTML
			if string(f.Expected) == `"markdown"` {
				want = Markdown
			} else if string(f.Expected) == "400" {
				want = BadRequest
			} else if string(f.Expected) == "406" {
				want = NotAcceptable
			}
			if got := Negotiate(fields, f.HasMarkdown); got != want {
				t.Fatalf("got %v want %v", got, want)
			}
		})
	}
}
func req(accept string) *http.Request {
	r := httptest.NewRequest("GET", "http://example.com/posts/hello?q=ok", nil)
	r.Header.Set("Accept", accept)
	return r
}
func basic() View[string, any] {
	return View[string, any]{Load: func(r *http.Request, access any) (string, *http.Response, error) { return "ok", nil, nil }, HTML: func(s string) (string, error) { return "<h1>" + s + "</h1>", nil }, Markdown: func(s string) (string, error) { return "# " + s, nil }}
}
func TestNegotiationDetails(t *testing.T) {
	for _, v := range []struct {
		fields []string
		want   Negotiation
	}{{[]string{"text/html;q=0.5", "text/markdown"}, Markdown}, {[]string{}, HTML}, {[]string{"", "text/markdown"}, Markdown}, {[]string{"\n"}, BadRequest}, {[]string{"\r\n"}, BadRequest}, {[]string{" \t\n"}, BadRequest}, {[]string{"\u00a0"}, BadRequest}, {[]string{"text/markdown;note=\"escaped\\\"quote\""}, NotAcceptable}, {[]string{"text/html;q=0.5;q=0.8"}, BadRequest}, {[]string{"text/markdown;x=\"\r\n\""}, BadRequest}} {
		if got := Negotiate(v.fields, true); got != v.want {
			t.Fatalf("%q: %v", v.fields, got)
		}
	}
	if got := EscapeMarkdownText("[x]<&\r\n# - 한글"); got != "\\[x\\]\\<\\& \\# \\- 한글" {
		t.Fatal(got)
	}
}
func TestVary(t *testing.T) {
	h := http.Header{"Vary": {"Origin, origin", "Accept"}}
	if err := VaryAccept(h, "X-Test", "x-test"); err != nil {
		t.Fatal(err)
	}
	if h.Get("Vary") != "Origin, Accept, X-Test" {
		t.Fatal(h)
	}
	if err := VaryAccept(h, "bad name"); err == nil {
		t.Fatal("accepted invalid field")
	}
	if err := VaryAccept(h, "*"); err != nil || h.Get("Vary") != "*" {
		t.Fatal(h, err)
	}
	for _, field := range []string{"", "a,b", "a\n"} {
		t.Run("invalid-"+field, func(t *testing.T) {
			defer func() {
				if recover() == nil {
					t.Fatal("expected construction panic")
				}
			}()
			Document([]string{field}, http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
		})
	}
	fields := []string{"X-Trusted"}
	view := basic()
	view.Vary = fields
	handler := NewHandler(view)
	fields[0] = "X-Later"
	w := httptest.NewRecorder()
	r := req("text/markdown")
	r.Header.Set("Vary", "X-Attacker")
	handler.ServeHTTP(w, r)
	if w.Header().Get("Vary") != "Accept, X-Trusted" {
		t.Fatal(w.Header())
	}
}
func TestAuthorizationAndLoadOnce(t *testing.T) {
	for _, accept := range []string{"text/html", "text/markdown"} {
		for _, stage := range []string{"success", "host", "gate", "authorize-error", "load-error", "render-error", "missing"} {
			t.Run(accept+"/"+stage, func(t *testing.T) {
				loads, html, markdown, gates := 0, 0, 0, 0
				view := basic()
				view.Authorize = func(r *http.Request) (any, *http.Response, error) {
					gates++
					if stage == "authorize-error" {
						return nil, nil, errors.New("SECRET")
					}
					if stage == "gate" {
						return nil, &http.Response{StatusCode: 403, Header: http.Header{"Vary": {"Origin"}}, Body: io.NopCloser(strings.NewReader("denied"))}, nil
					}
					return nil, nil, nil
				}
				view.Load = func(r *http.Request, a any) (string, *http.Response, error) {
					loads++
					if a != nil {
						t.Fatal(a)
					}
					if stage == "load-error" {
						return "", nil, errors.New("SECRET")
					}
					if stage == "missing" {
						return "", &http.Response{StatusCode: 404, Header: http.Header{}, Body: io.NopCloser(strings.NewReader("missing"))}, nil
					}
					return "alice", nil, nil
				}
				view.HTML = func(s string) (string, error) {
					html++
					if stage == "render-error" {
						return "", errors.New("SECRET")
					}
					return s, nil
				}
				view.Markdown = func(s string) (string, error) {
					markdown++
					if stage == "render-error" {
						return "", errors.New("SECRET")
					}
					return s, nil
				}
				selected := NewHandler(view)
				handler := Document([]string{"Cookie"}, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if stage == "host" {
						w.WriteHeader(401)
						_, _ = io.WriteString(w, "host denied")
						return
					}
					selected.ServeHTTP(w, r)
				}))
				w := httptest.NewRecorder()
				handler.ServeHTTP(w, req(accept))
				want := 200
				switch stage {
				case "host":
					want = 401
				case "gate":
					want = 403
				case "missing":
					want = 404
				case "authorize-error", "load-error", "render-error":
					want = 500
				}
				if w.Code != want || strings.Contains(w.Body.String(), "SECRET") {
					t.Fatal(w.Code, w.Body)
				}
				if stage == "host" && (gates != 0 || loads != 0) || (stage == "gate" || stage == "authorize-error") && loads != 0 {
					t.Fatal(loads, gates)
				}
				if stage == "success" && (loads != 1 || html+markdown != 1 || accept == "text/markdown" && html != 0) {
					t.Fatal(loads, html, markdown)
				}
				if !strings.Contains(w.Header().Get("Vary"), "Cookie") || w.Header().Get("Cache-Control") != "private, no-store" {
					t.Fatal(w.Header())
				}
			})
		}
	}
}
func TestCancellationAndNonRead(t *testing.T) {
	loads := 0
	view := basic()
	view.Load = func(*http.Request, any) (string, *http.Response, error) { loads++; return "", nil, nil }
	handler := NewHandler(view)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req("text/markdown").WithContext(ctx))
	if loads != 0 || w.Code != 500 {
		t.Fatal(loads, w.Code)
	}
	r := req("text/markdown")
	r.Method = "POST"
	w = httptest.NewRecorder()
	handler.ServeHTTP(w, r)
	if w.Code != 405 || w.Header().Get("Allow") != "GET, HEAD" {
		t.Fatal(w.Code)
	}
	w = httptest.NewRecorder()
	Document(nil, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(202) })).ServeHTTP(w, r)
	if w.Code != 202 || w.Header().Get("Vary") != "" {
		t.Fatal(w)
	}
}
