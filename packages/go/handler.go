package markdownrender

import "net/http"

// View loads shared authorized data once and renders only the selected representation.
// A non-nil Response from Authorize or Load is final; nil access is not a denial.
// Host authentication/resource policy must wrap the handler before this extra gate.
// Callbacks must not commit responses or retain request state after returning.
type View[Data, Access any] struct {
	Vary      []string
	Authorize func(*http.Request) (Access, *http.Response, error)
	Load      func(*http.Request, Access) (Data, *http.Response, error)
	HTML      func(Data) (string, error)
	Markdown  func(Data) (string, error)
}

// NewHandler validates trusted configuration at construction. A nil Markdown callback
// registers HTML-only; HTML and Load are required. Direct non-read calls return 405;
// an outer Document wrapper leaves host non-read behavior unchanged.
func NewHandler[Data, Access any](view View[Data, Access]) http.Handler {
	if view.Load == nil || view.HTML == nil {
		panic("HTML and Load callbacks are required")
	}
	return Document(view.Vary, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			writeError(w, r, http.StatusMethodNotAllowed)
			return
		}
		var access Access
		if view.Authorize != nil {
			grant, denial, err := view.Authorize(r)
			if denial != nil {
				writeResponse(w, r, denial)
				return
			}
			if err != nil {
				writeError(w, r, http.StatusInternalServerError)
				return
			}
			access = grant
		}
		selection := Negotiate(r.Header.Values("Accept"), view.Markdown != nil)
		if selection == BadRequest || selection == NotAcceptable {
			writeError(w, r, int(selection))
			return
		}
		if r.Context().Err() != nil {
			writeError(w, r, http.StatusInternalServerError)
			return
		}
		data, response, err := view.Load(r, access)
		if response != nil {
			writeResponse(w, r, response)
			return
		}
		if err != nil {
			writeError(w, r, http.StatusInternalServerError)
			return
		}
		render, contentType := view.HTML, "text/html; charset=utf-8"
		if selection == Markdown {
			render, contentType = view.Markdown, "text/markdown; charset=utf-8"
		}
		body, err := render(data)
		if err != nil || r.Context().Err() != nil {
			writeError(w, r, http.StatusInternalServerError)
			return
		}
		writeString(w, r, http.StatusOK, contentType, body)
	}))
}
