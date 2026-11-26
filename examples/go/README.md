# Go net/http example

Local-only Go 1.27.3 host for the unpublished `ddg.local/markdown-render` module.
The local `replace` in go.mod is development wiring, not a public module identity.
Apache-2.0; HTML uses the host's standard html/template, Markdown an explicit string
renderer. No router or template-engine dependency is installed by the library.

```bash
cd examples/go
go run . -listen 127.0.0.1:0
go test ./...
go test -race ./...
go vet ./...
```

The server prints its random loopback URL. Request that SAME URL with
`Accept: text/html` or `Accept: text/markdown`. Missing/empty/SP-HTAB-only Accept
selects HTML; comma-only/malformed values return 400 and unsupported types return 406.
HTML-only routes use the same default; host policy still precedes selection.

| Path | Behavior |
| --- | --- |
| `/` | Public HTML/Markdown, shared data |
| `/posts/hello-world?q=...` | PathValue/query propagation and inline escaping |
| `/posts/missing` | Explicit loader 404 |
| `/account` | Host policy then additional view gate |
| `/host-account` | Host-only policy |
| `/html-only` | Registered HTML-only; Markdown-only request is 406 |
| `/wildcard` | Declared Vary wildcard |
| `/error`, `/panic`, `/host-panic` | Generic precommit errors and panic recovery |
| `/unregistered`, `/api/echo`, `/robots.txt` | Ordinary host behavior, no negotiation |

`X-Example-User: alice|bob` is client controlled and demonstrates ordering ONLY.
It is not session/token verification; do not expose real private data. Host resource
checks can deny with `X-Example-Resource: deny`; additional gates with
`X-Example-Hook: deny|throw`. The host stores grants under private typed context
keys. The loader checks the grant again. No global user state or internal endpoint.

Registered routes wrap the entire host policy in Document, so early denials retain
challenge/cookies and final Vary/no-store. Headers show load/render/check counts;
Markdown loads once and renders HTML zero times. HEAD has GET metadata/counters
and no wire bytes. Non-read requests retain host 202 behavior.

Repository checks: `node --test tests/go.integration.test.mjs` runs go-run and
trimpath/stripped built servers; `node --test tests/go.package.smoke.test.mjs` builds
an isolated versioned file-module proxy and independent consumer without replace.
Use Go 1.27.3 on PATH (or DDG_GO) and temporary GOPATH/GOMODCACHE/GOCACHE.
No app deployment, public module tag, remote proxy or sumdb verification is claimed.
