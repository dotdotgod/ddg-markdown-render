# Native Axum local example

Unpublished/private host, Rust/Cargo1.99.1, Axum0.8.9/Tokio1.54.1/Tower0.5.3.
The Cargo path dependency is development wiring, not external artifact proof.
Apache-2.0; no template engine or framework-internal modification.

```bash
# examples/axum, approved temporary toolchain:
cargo run --locked
cargo test --locked
cargo clippy --all-targets -- -D warnings
# repository root, Node22.23.4 + approved Cargo/Rust homes:
node --test tests/axum.audit.test.mjs tests/axum.integration.test.mjs tests/axum.package.smoke.test.mjs
```

The ordinary Tokio/Axum server binds 127.0.0.1:0 and prints its URL. That SAME URL
serves HTML or Markdown by Accept. HTML uses a host-owned safe text escape function;
Markdown uses explicit inline escaping. Neither renderer runs before the other.
Current local missing/empty/SP-HTAB-only Accept selects HTML after native host policy,
including HTML-only routes; comma-only/malformed400 and q=0/406 are unchanged.
See the [contract](../../docs/spec/HTTP_CONTRACT.md).

| Path | Behavior |
| --- | --- |
| `/`, `/posts/hello-world?q=...` | Public shared data and safe dynamic path/query text |
| `/account`, `/host-account` | Native host auth + resource extractor; optional extra gate |
| `/owners/alice` | Native resource ownership extractor before negotiation |
| `/html-only`, `/wildcard` | Available views / trusted Vary wildcard |
| `/posts/missing` | Deliberate loader404 |
| `/?load=error`, `/?render-error=1` | Generic secret-free500 |
| `/?load=deny` | Deliberate native loader denial |
| `/numbers/nope` | Native Path extractor400 |
| `/redirect` | Native host302, not media negotiation redirect |
| `/stream`, `/stream-error` | Incremental native Body, postcommit failure abort |
| `/unregistered`, `/api/echo`, `/robots.txt` | Ordinary host behavior, no document policy |

X-Example-User alice|bob is client-controlled FLOW TEST data, not authentication.
Real hosts verify credentials and resource access independently. Resource denial
uses X-Example-Resource; extra gate uses `?gate=deny|error`. Native auth + extractors
finish before the helper can load; request-local trace/counts prove that ordering.
Host non-read202 and unregistered/method fallback behavior are retained.

Middleware added LAST enters FIRST: outer response policy -> count fixture ->
host auth -> native resource extractor -> handler -> optional gate -> selection ->
load1 -> only selected renderer. Markdown HTML-render count is0. Cookies/security/
challenge/Location/status and final Vary/no-store survive downstream overwrites.
No global user state, internal Markdown endpoint, detached load task or HTML scraping.
Native Hyper HEAD emits0 bytes. Producers own cancellation/cleanup; no guarantee
that every real disconnect drops an active handler. No TLS/CDN/deployment or public
crate restore/ownership is claimed. See maintained Axum architecture/test evidence.
