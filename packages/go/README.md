# Go explicit HTML/Markdown views

Local-development module `ddg.local/markdown-render`, Apache-2.0, Go **1.27.3**.
This identity is intentionally local, not a registered domain/repository or public
module. No remote/tag/public proxy publication is performed. No runtime dependencies,
router or Markdown template engine are required; only the Go standard library.

## Minimal host composition

```go
import (
    "net/http"
    markdown "ddg.local/markdown-render"
)

// The host implements these callbacks and its authentication/resource middleware.
view := markdown.View[Page, *Grant]{
    Vary: []string{"Cookie"},
    Load: loadAuthorizedPage,
    HTML: renderExistingHTML,
    Markdown: renderExplicitMarkdown,
    Authorize: optionalAdditionalPolicy,
}
// Important: Document wraps the ENTIRE host middleware so early denials finalize.
mux.Handle("/account", markdown.Document(view.Vary,
    existingHostPolicy(markdown.NewHandler(view))))
```

`Load` is `func(*http.Request, Access) (Data, *http.Response, error)`;
`Authorize` is `func(*http.Request) (Access, *http.Response, error)` and optional.
Renderers are `func(Data) (string, error)`. HTML and Load are required; a nil
Markdown callback registers HTML-only. Configuration errors panic at construction.
Use a private typed context key to reuse the host's verified grant in callbacks.
Never treat an unsigned identity header as authentication. The example's headers
exercise ordering only and cannot protect real private data.

A non-nil returned Response is final (even alongside an error) and its body is
closed after copying. A nil grant is access, not a denial. Without a Response,
errors become generic 500s. Host middleware writes its intentional denial through
ordinary net/http; the view is never called. Protect every other data entrypoint
separately. Callback code must not write a response or continue work after returning.

## HTTP behavior

- `Negotiate([]string, hasMarkdown)` takes `Header.Values("Accept")`. Missing,
  empty or SP/HTAB-only combined input selects HTML, including HTML-only routes.
  Repeated fields combine; empty members beside valid ranges are ignored. Comma-only
  lists and malformed syntax return BadRequest (400); unavailable views return
  NotAcceptable (406). Wildcard/ties still prefer HTML. No redirects/sniffing URLs.
- `NewHandler` loads once and calls only the selected renderer, including HEAD.
  Direct non-read requests get 405; compose host non-read handling outside it.
- `Document(vary, next)` affects registered GET/HEAD only. Unregistered/API/asset
  routes must stay outside. Trusted vary is validated/copied; `VaryAccept` merges
  case-insensitively, deduplicates and preserves `*`, never request Vary.
- Final Cache-Control is private, no-store; CDN-Cache-Control and
  Cloudflare-CDN-Cache-Control are no-store. Cookies/security/challenge/status stay.
  Only policy/framing-owned field names are normalized, not arbitrary host headers.
- The writer finalizes before WriteHeader/implicit Write/ResponseController Flush.
  It preserves 1xx then final status; repeated final statuses do nothing. Native
  net/http retains content sniffing, length inference, write errors and HEAD wire
  suppression. The wrapper never buffers/collects an HTML or denial stream.
- Panic before commitment becomes generic 500 with stale entity framing cleared.
  Panic after commitment and http.ErrAbortHandler propagate to the server's abort
  handling; a partial response cannot safely become a new 500.
- Use `http.NewResponseController(w)` for flush/deadlines. Legacy `http.Flusher`
  is exposed only if the original writer implements it. `Unwrap` preserves controller
  traversal; Hijacker/Pusher/ReaderFrom are not advertised. io.Copy uses Write.
  Upgrade/hijack/SSE/HTTP2 push and arbitrary middleware relying on those direct
  assertions are outside support. Unwrap does not forbid a host from hijacking.
- Cancellation is the host/callback/body producer's responsibility: honor
  Request.Context. Arbitrary blocking Response.Body readers are not made cancellable.
  HEAD copies returned response bodies just as GET to preserve native headers; a
  returned body must finish or react to cancellation and release resources on Close.
- `EscapeMarkdownText` escapes inline text only, not URLs/code/tables/template source.

See the example and repository architecture/test guides for reproducible commands,
actual wire coverage and local module-proxy artifact consumption. The example's
local replace is development-only; the independent consumer has no replace/link.
Public module identity, sumdb/remote restore and release approval remain pending.
