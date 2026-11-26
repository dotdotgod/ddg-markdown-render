# Axum verification

Status: unpublished local native adapter, Rust/Cargo1.99.1, Axum0.8.9,
Tokio1.54.1/Tower0.5.3/http1.5.0. No public crate/remote/deployment work.

## Commands

Use the approved temporary RUSTUP_HOME/CARGO_HOME and PATH, not a global install.
DDG_CARGO_AUDIT may select the temporary cargo-audit0.22.2 binary. Tests sanitize
child environments; source integration deliberately reuses the explicitly supplied
private Cargo cache. Independent consumption instead creates a fresh empty Cargo home.

```bash
# packages/axum and examples/axum, separately:
cargo fmt --check
cargo test --locked
cargo test --locked --release
cargo clippy --all-targets -- -D warnings
cargo tree --edges normal
cargo tree --edges features
cargo audit --json
# packages/axum, isolated copy (or --allow-dirty for this uncommitted local tree):
cargo package --list --locked
cargo package --locked
# root, Node22.23.4 plus temporary Rust environment:
node --test tests/axum.audit.test.mjs tests/axum.integration.test.mjs tests/axum.package.smoke.test.mjs
```

## Local policy regression (2026-10-28 UTC)

Current local [policy](../spec/HTTP_CONTRACT.md) defaults absent/empty/SP-HTAB-only
Accept to HTML, including HTML-only routes. Comma-only/malformed400, q=0/406 and
native host policy before selection remain. The38-case suite and native/artifact
audits pass; package evidence below describes the current local artifact.

- Library7 native tests pass in debug/release, including all38 portable fixtures.
  Host2 Tower oneshot tests pass in both modes; fmt/clippy-Dwarnings pass both projects.
- Native original debug/release servers and independent debug/release consumer each
  run all38 raw fixtures plus6 lifecycle groups. No skips or expectation relaxation.
- Source wire/audits93 nodes, independent wire/audit92 nodes; audit-schema self-check1.
  Combined Node186/186 passes, exit0; no fixture or audit skips.
- Native lock audits: library32 entries (INCLUDING dev dependencies), host50,
  independent consumer50, zero vulnerabilities/warnings. Normal-edge library inventory
  has one direct normal dependency Axum0.8.9 with default features disabled, not a claim
  that the lock graph is pure production. No runtime template engine/server is bundled.

Coverage includes same URL both expressions, q/specificity/charset/quoted comma and
whole-header400/unavailable406; current 38-case missing/empty/OWS/repeated fields, invalid non-UTF8 raw
HeaderMap, literal/escaped quoted controls, ASCII-only tokens/OWS, inline Unicode escaping.
Trusted Vary input mutation cannot change config; opaque native bytes stay intact,
case-insensitive dedup and early/final wildcard pass. Body identity/poll0/drop0, native
status/extensions/length/encoding/cookies/challenge remain. Source does not read bodies.

Real host authentication401/resource extractor403 precede malformed selection, load0;
optional gate deny/error applies to both views, host-only remains distinct. Layer trace
proves policy -> host -> extractor -> handler -> gate -> load -> selected render ordering.
Native Path rejection400 is finalized; explicit load404/403/native response and generic
load/render500 preserve intended body/errors. Chosen native gate/load/render cookies are
asserted before consuming bodies. Host302 retains Location, not negotiation redirects.

GET/HEAD200/400/401/403/404/406/500/302 metadata/cookie/challenge/count parity and0 bytes;
raw TCP inspects actual octets after HEAD header terminator for representative success,
invalid/auth/error/stream responses. Native stream GET/HEAD status/type/policy/cookies
match without inventing a Content-Length. Multibyte HTML/Markdown lengths match bytes.
XSS-shaped path/query is HTML-escaped independently and Markdown-inline escaped; no
HTML scraping or unsafe literal script interpolation. Concurrent24 alternating users
never mix grants, loaders run1 and Markdown HTML-render0. Nonread/native405/unknown404/
API/static pass through without document policy.

Stream chunks arrive>=200ms apart; native error first exposes200/final headers/partial
one, then aborts without new500/secret. A dropped active loader future releases its guard
once and completes/render0; actual HTTP-disconnect cancellation and arbitrary blocking/
detached tasks are NOT certified. Panics, producer cleanup, TLS/HTTP2/upgrade/SSE/browser/
CDN/production authentication remain host responsibilities/untested boundaries.

## Archive, consumer and audits

Actual cargo package archive allowlist is eight files: Cargo.lock, Cargo.toml,
Cargo.toml.orig, LICENSE, README.md, src/lib.rs, src/negotiate.rs, src/response.rs.
License equality and normalized manifest no path-dependency/fake SCM/publication pass.
Normal package verification compiles the extracted archive; fixture tests are intentionally
excluded, not falsely reported as shipped. Source-only tests run separately first.

The independent consumer uses an actual .crate through standard HTTP sparse registry,
not source links. Test registry serves STATIC files only on OS-assigned loopback port,
using Python standard library. Native Cargo has exact registry/version, fresh CARGO_HOME,
no copied config/credentials/cache, no path/patch/source replacement. Metadata requires
local sparse source for the artifact, crates.io source for upstream dependencies; cache
archive SHA256 equals index and packaged bytes. Both native builds/full HTTP matrices
and independent cargo-audit pass. 2026-10-28UTC regression .crate SHA256:
`cb0414618cde542fe4f8d53930c3e633f026df0fcdf6d1bb8b553e8947132921`.
Each run inspects its own archive; README/build metadata changes can change its hash.
Public registry identity/signing/restore remain deferred.

Cargo-audit reports must have false/0/empty vulnerability list, no warnings/errors,
positive lock entry count and nonempty database revision. A schema regression test
rejects malformed/inconsistent reports. Database revision:
40f5be6fb12ed93fc591bf4ab23b7d793b3f2239. Advisory inventory excludes compiler/OS/
reachability; other adapters' known HTTP/security failures remain enabled.

All test roots/targets/homes are temporary; random loopback addresses and owned process
groups terminate before directory removal. No source app cache/build output overwrite,
global SDK changes, Git stage/commit/remote/push, public publish or deployment. User
127.0.0.1:3000/PID19750 is preserved. See [architecture](../arch/AXUM.md).
