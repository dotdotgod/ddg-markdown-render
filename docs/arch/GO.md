# Go net/http integration

Status: unpublished local implementation, Go **1.27.3**. Only the native standard
library is required. The module path `ddg.local/markdown-render` is deliberately
local; no public repository ownership or remote module availability is claimed.
See [setup](../../packages/go/README.md) and [verification](../test/GO.md).

## Request and authorization flow

```text
ServeMux explicit document registration
  -> Document(response policy around the entire host middleware)
    -> host credential/resource policy, private typed request context grant
      -> NewHandler optional restrictive Authorize
        -> strict Accept -> Load once -> HTML OR Markdown string renderer
```

The same authorized data loader serves both representations; HTML is never rendered
first for Markdown. NewHandler validates Load/HTML presence; nil Markdown means
registered HTML-only. Authorize and Load may return a native Response, which is
final even alongside an error; nil access is not denial. Unexpected callback errors
are generic 500s. Host middleware preserves its own denial status/body/cookies and
challenge. The demo does not implement real credentials, sessions, OAuth or MCP.

A public ServeMux registers only fixed and single-parameter document routes. Its
PathValue and original query reach the loader. Unregistered/API/assets and non-read
requests keep host behavior; other data entrypoints need independent protection.
No internal Markdown endpoint, routing engine, file discovery or template engine.

## Negotiation and final writer

Header.Values retains raw missing/empty/repeated inputs; repeated fields combine.
Current local selection defaults missing/empty/SP-HTAB-only input to HTML, including
HTML-only routes. Empty members beside valid ranges are ignored; comma-only lists
remain 400. Specificity/parameters/q=0, HTML ties, malformed400 and unavailable406 remain.
Vary declarations are trusted configuration, validated and copied on construction.
Existing multi-value response Vary is merged/deduplicated case-insensitively,
wildcards win, request Vary is never trusted. Only policy/entity-owned fields are
case-normalized, including direct noncanonical host Header map keys.

Document finalizes three no-store headers before final WriteHeader, implicit Write
or ResponseController Flush. Informational statuses are forwarded without final
commitment; duplicate final status is ignored. Native net/http owns implicit status,
content sniffing/inferred length/write errors and HEAD wire suppression. The wrapper
never buffers a body. Explicit string helpers know the exact UTF-8 byte length;
returned Response bodies stream through io.Copy and always Close, including HEAD.

ResponseController uses FlushError before Unwrap so flush cannot skip finalization.
Legacy Flusher is exposed only when the original writer implements it. Unwrap keeps
controller deadlines/other native traversal; ReaderFrom/Hijacker/Pusher assertions
are not advertised. io.Copy falls back to Write. Upgrade/hijack/SSE/HTTP2 push and
legacy capability assertions are outside support; Unwrap is not a hijack prohibition.

Precommit panic becomes generic 500 after stale entity framing/validators are cleared.
Postcommit panic and http.ErrAbortHandler propagate for native connection/stream abort,
never append a fresh error page. After-commit host header mutations cannot be repaired.
Callbacks and body producers must honor Request.Context; arbitrary blocking Body.Read
is not forcibly cancelled. Concurrent writes to one response are unsupported by net/http.

## Package boundary

Apache-2.0 source distribution contains go.mod, README/license and four runtime files.
The example uses only a development replace; independent consumption uses an actual
versioned file proxy .mod/.info/.zip with correct module@version prefixes, isolated
cache and no replace/link/workspace. Local checksum verification is not sumdb or
public remote restore. The real public module path and immutable VCS tags remain
release work. Neither these local tests nor a clean Go audit clear other adapters'
existing HTTP/security failures or certify CDN/application deployment.
