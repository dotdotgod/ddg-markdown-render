# Axum explicit Markdown views

Unpublished Apache-2.0 local crate, Rust/Cargo **1.99.1**, edition2024,
Axum0.8.9. Only this compiler is tested; no upstream MSRV claim. `publish=false`.
Runtime dependency is Axum with default features disabled. Tokio server/Tower test
utilities are host/test dependencies, not a mandatory template engine/runtime wrapper.
No public repository/namespace ownership or crates.io availability is claimed.

## Native host composition

```rust
use axum::{middleware, Router, routing::get};
use ddg_markdown_render_axum::{ResponsePolicy, response_policy};
let policy = ResponsePolicy::new(&["Cookie"])?;
let app = Router::new().route("/account", get(account))
    .route_layer(middleware::from_fn(existing_host_auth))
    // Last added enters first: wrap host auth AND native extractors.
    .route_layer(middleware::from_fn_with_state(policy, response_policy));
```

Host functions above are application code. `account` must run native credential
and resource extractors/handler policy BEFORE calling `document`. A Markdown
middleware shortcut must never bypass an extractor. Keep other data entrypoints
protected separately; unregistered/API/assets/method fallbacks stay outside policy.

```rust
let response = document(
    &headers, true,
    async { additional_policy().await }, // Result<Grant, Failure>; Ok(()) also permits
    |grant| async move { load_authorized_data(grant).await },
    |data| Ok(existing_html_response(data)),
    |data| Ok(format!("# {}", escape_markdown_text(&data.safe_title))),
).await;
```

`document` awaits the optional/additional gate supplied by the host, negotiates,
creates/awaits one load and invokes only the selected renderer. A trivial
`async { Ok(()) }` omits extra restrictions. Native HTML returns Response; Markdown
returns explicit String. Use `has_markdown=false` for registered HTML-only views.
Failure::Response preserves a deliberate native response (From<Response>); the
boxed payload keeps Result futures small. Failure::Unexpected emits a fresh generic
500 without exception text. Native host denials/extractor rejections remain final.
Panics are host-owned, not universally caught. Use host-safe HTML escaping separately;
Markdown inline escaping is not HTML/URL/code/table/template-source encoding.

## Response and cancellation boundary

- Strict raw HeaderMap Accept combines every field. Absent/empty/SP-HTAB-only input,
  wildcard and ties select HTML, including HTML-only routes. Empty members beside
  valid ranges are ignored; comma-only lists and invalid raw bytes/grammar return400.
  Unavailable406 and host authorization before selection remain unchanged.
- Trusted Vary declarations are copied/validated. Final headers retain all native
  fields (including opaque bytes), deduplicate ASCII-case-insensitively and respect
  `*`; request Vary is never trusted. Three no-store fields are enforced.
- `ResponsePolicy::finalize(&mut response, &early_response_headers)` supports trusted
  earlier host response Vary snapshots. The middleware uses only final response
  fields and configured declarations; do not pass incoming request headers as early.
- Finalizer mutates headers only: native status, extensions, cookies/challenge,
  framing and SAME body remain. No HTML/stream collection, polling or conversion.
  Native Axum/Hyper HEAD suppresses bytes with GET-equivalent representation metadata.
- No tasks are spawned. Dropping the document future drops in-flight loader work.
  This is NOT a claim that every HTTP client disconnect automatically cancels a
  handler; detached tasks/blocking producers/stream resource cleanup are host-owned.
  Native partial-stream errors cannot become a fresh500 after commitment.

No custom server, internal endpoint, route generator, credential provider, async
runtime abstraction, edge/CDN or deployment is included. Use the local .crate;
registry publication and anonymous public restore are deferred. See repository
architecture/verification guides for actual server and independent artifact checks.
