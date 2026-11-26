# Astro + Cloudflare Workers adapter

## Status and baseline

Experimental implementation under Apache-2.0. Version 0.1.0-alpha.0 is public;
@alpha install/ESM/types/build and library-consumer audit were verified at release.
Unintended latest-tag removal is blocked by npm E403.
Normal HTML/Markdown negotiation and local packaging were verified under the earlier policy.
Current local source defaults empty/SP-HTAB-only Accept to HTML; dev/preview each pass
all38 shared cases. The 0.1.0-alpha.1 release includes this default; 0.1.0-alpha.0 retains the old parser.
See [verification](../test/ASTRO.md) and [release status](../test/ASTRO_RELEASING.md).
Stable/latest publication and deployment remain outside approval.

Local baseline: Astro 7.4.13, @astrojs/cloudflare 14.4.9, Wrangler 4.168.0,
Node.js 22.23.4, pnpm 11.25.0, TypeScript 5.9.3. The 0.1.0-alpha.1 peer is Astro 7.4.13; 0.1.0-alpha.0 pinned 7.4.2. No wider compatibility range or actual Cloudflare edge behavior is certified.

## Boundaries and dependencies

- packages/astro: TypeScript ESM library; Astro peer only, no Next/React dependency.
- examples/astro-cloudflare: private host app using the official adapter.
- tests/fixtures/http: shared protocol data, not a shared runtime.
- tests/astro.integration.test.mjs: isolated dev and build/preview HTTP suites.
- tests/astro.package.smoke.test.mjs: temporary consumer outside the workspace.

Pure negotiation and escaping were initially ported rather than extracting shared
runtime code (Q9 A). The approved local empty-Accept default now updates all adapters.
Fixtures and equivalent expected outputs guard drift; maintain fixes in both copies.
Astro response handling adds platform-specific no-store, text charset, Vary
deduplication and error HEAD treatment. It is not byte-identical to Next's helper.

The root toolchain requires Node.js >=22.23.4 <23. Existing published Next engines
remain unchanged. Local validation used a temporary Node binary, not a global
replacement. pnpm allowBuilds authorizes only esbuild/workerd installation scripts.

## Request flow

```text
GET/HEAD -> pure route resolver -> outer library finalizer
  -> host middleware/grant in locals
    -> host denial OR Accept selection
      -> HTML next() OR Markdown authorize -> one load -> render
  -> preserve stream/status/headers, merge Vary, no-store, HEAD
```

The wrapper takes `{ resolve, host?, vary? }`. The resolver distinguishes
undefined (unregistered), null (HTML-only), and a constructed Markdown handler.
It runs before host policy and must not load protected data or rely on later
identity locals. Registration uses fixed paths and one dynamic segment; Astro
supplies synchronous params. Preserve URL and query; no internal endpoint or
rewrite is needed. Non-GET/HEAD and unregistered requests retain host handling.

All protection must run inside the supplied host middleware, or at an authorized
data boundary shared by both views. Passing `sequence(...)` as host preserves
explicit middleware ordering. Putting authorization only in an HTML continuation
would bypass it for Markdown. Host rewrites through next(payload) are not supported.

The host owns credentials and resource permission checks. An optional Markdown
view hook can add denial but cannot undo host denial. Any non-Response result,
including undefined, is access, not an implicit deny. HTML loaders keep equivalent
checks. Context/credentials are not automatically serialized, stored globally or
accepted from unsigned internal headers. Demo x-example-user is not authentication.

## Response and caching decisions

- Forward body streams, status/statusText and headers, including multiple Set-Cookie.
  Astro cookies are appended by the official adapter after rendering.
- Merge trusted host/view Vary with Accept on successes, denials and errors.
  Deduplicate existing tokens case-insensitively; preserve wildcard.
- Enforce private, no-store and both CDN-Cache-Control and
  Cloudflare-CDN-Cache-Control: no-store, even over a permissive host CDN header.
- Normalize bare HTML/plain Content-Type to UTF-8. Explicit alternative media types
  and non-UTF-8 host parameters are not silently replaced.
- HEAD normally uses null; 404/500 use an empty byte stream. Astro reroutes null-body
  errors after middleware and can change Content-Type, breaking GET/HEAD parity.
  The empty stream keeps the headers and emits zero HTTP body bytes.
- Pre-response exceptions fail closed with a generic 500. Exceptions after streaming
  starts remain stream errors; they cannot be replaced without buffering HTML.

No external proxy, custom server, dependency patch, cache storage or custom
Cloudflare adapter is used. Local sessions, image bindings, remote bindings and
state persistence are disabled. This does not authorize deploying the example.

## Empty Accept policy and release boundary

The current local [shared contract](../spec/HTTP_CONTRACT.md) selects HTML for missing,
empty or SP/HTAB-only Accept, including HTML-only routes. Comma-only lists and other
malformed values still return 400; host authorization precedes negotiation. The enabled
HTTP fixture checks that approved behavior; dev/preview each pass all38 cases.

Historically, local dev/preview and direct workerd lost empty values and returned HTML
200 while the old contract required 400. Q10 permitted experimental progress with that
failure disclosed. Miniflare discards falsey values, but direct-workerd reproduction did
not establish it as solely a JavaScript bug. The lost distinction no longer changes
selection under the new policy; it does not certify actual edge/CDN behavior.

Published 0.1.0-alpha.0 still contains the old empty-header parser and its historical
verification limits. No dependency patch, forwarding workaround or publication occurred.

## Deferred scope

SSG/prerendered negotiation, Pages, other adapters, base/locales, catch-all routes,
generators, arbitrary host rewrites, actual credential providers, MCP, browser
navigation and deployed cache behavior remain unverified or unsupported.

## Official references

- [Astro middleware](https://docs.astro.build/en/guides/middleware/)
- [Cloudflare adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/)
- [On-demand rendering](https://docs.astro.build/en/guides/on-demand-rendering/)
- [Cloudflare HTTP headers](https://developers.cloudflare.com/fundamentals/reference/http-headers/)
