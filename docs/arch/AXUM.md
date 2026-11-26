# Axum native integration

Status: unpublished local adapter, Rust/Cargo1.99.1/edition2024, Axum0.8.9,
Tokio1.54.1/Tower0.5.3/http1.5.0. Only the actual compiler is claimed, not an
upstream/lower MSRV. See [setup](../../packages/axum/README.md) and
[verification](../test/AXUM.md). Public crate ownership/restore/deployment is deferred.

## Native lifecycle

```text
outer response_policy route_layer (added LAST, enters FIRST)
 -> ordinary host middleware -> native credential/resource extractors
 -> handler permission policy -> document helper
 -> optional restrictive gate -> strict raw Accept
 -> create/await one shared authorized loader -> native HTML OR explicit Markdown
 <- host response headers <- outer final response policy
```

Do not branch to Markdown in middleware before native extractors. Host grants live
in typed request Extensions/state, never global identities or unsigned forwarding.
The example uses client-controlled demo identities only, not verified credentials.
Optional gate Ok(access) permits (Ok(()) omits extra policy); native Failure::Response
is final, preserving host status/body/cookies/challenge. Unexpected callback Result
errors explicitly map to Failure::Unexpected and fresh generic500. Panics and native
host exception policies are not universally caught or replaced.

A plain generic async function owns/awaits work directly, no task spawning, async
trait layer, boxed loader future or cross-framework runtime. Loader future creation
happens only after gate/selection; allowed Markdown load1/HTML-render0. Dropping an
active document future drops its loader guard once without completing/rendering.
This proves future-drop cancellation, NOT automatic cancellation on every HTTP
client disconnect. Detached tasks/blocking producers and resource cleanup stay host-owned.

## Header and body semantics

Strict HeaderMap selection combines every Accept field. Missing/empty/SP-HTAB-only
combined input selects HTML, including HTML-only routes; empty members beside valid
ranges are ignored. Comma-only lists, invalid non-ASCII raw fields and malformed syntax
reject400. Native extractors still run first. q/parameters/specificity/zero-quality,
HTML ties and unavailable406 are unchanged.

ResponsePolicy validates ASCII trusted Vary declarations and copies immutable config.
Final current and explicitly trusted early RESPONSE fields merge with Accept/declarations.
Opaque native HeaderValue bytes are preserved as members; SP/HTAB trimming, dedup and
wildcard collapse intentionally normalize the combined header. No lossy UTF-8 rewrite
or request-Vary trust. The default middleware uses final response fields/declarations;
hosts needing early snapshots call the public finalize helper with trusted response headers.

Only headers are mutated: SAME Body address, no poll/read/collection/drop, native status,
Response extensions, Content-Length/Encoding, challenge and repeated cookies retained.
Three cache fields become private,no-store / no-store. Native Axum/Hyper strips HEAD
bytes with GET-equivalent metadata; the library does not replace or collect HEAD bodies.
HTML escaping is a host concern distinct from Markdown inline escaping; the example
escapes dynamic HTML text separately. Streams retain backpressure/incremental delivery;
a native postcommit body error aborts the partial200 rather than emitting a fresh500.

Explicit registered GET/HEAD only; non-read methods, method fallback, unregistered404,
API/assets remain ordinary host behavior. No internal endpoint/generator/template engine,
custom application server, framework patch or external response proxy is introduced.

## Artifact and audit

Library's only direct normal dependency is exact Axum with default features off;
Tokio server/Tower util/serde fixture tooling stay dev/example scope. Lock audits include
dev dependencies and are labeled accordingly; normal-edge cargo tree is separate runtime
inventory. Native cargo-audit failure or inconsistent/error report fails the enabled gate.
Finding-free inventory does not certify compiler/OS/reachability/production configuration.

Native cargo package verifies an eight-file .crate (Cargo normalized/original manifests,
lock, Apache license/README and three runtime Rust files). Tests/fixtures are deliberately
outside distribution, run separately before package verification. Isolated source copies
require no commit or Git manipulation. publish=false prevents public publication; missing
SCM/homepage metadata is reported, not fabricated.

A standard Python static-file test registry serves sparse index/artifact files only.
Fresh CARGO_HOME starts empty, exact private-registry dependency restores the inspected
archive/checksum; upstream dependencies explicitly retain crates.io index identity.
No path/patch/source replacement/cache-copy fallback. Independent debug/release native
hosts rerun the full HTTP matrix; static registry is never an application server/proxy.
No public crates.io publish/name reservation/yank/restore or TLS/CDN support is claimed.
