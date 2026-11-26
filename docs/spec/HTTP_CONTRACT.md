# HTTP representation contract

Status: experimental local implementations; Next.js HTML Vary remains failing.
Local source defaults missing/empty/SP-HTAB-only Accept to HTML; 38-case policy regressions pass.
Published Next/Astro 0.1.0-alpha.0 artifacts are unchanged and retain the earlier empty-header behavior.
Nuxt's required-consumer audit and Laravel's locked-host audit block security completion.

For host credential wiring and optional MCP access, use the
[authentication integration guides](../authentication/README.md). Session/OAuth
providers and an MCP adapter are not implemented or certified by this contract.

## Negotiation

- Registered document routes negotiate GET and HEAD using Accept, never Content-Type.
- Representations are text/html; charset=utf-8 and text/markdown; charset=utf-8.
- Missing/null Accept, an empty value, or a value containing only HTTP OWS (SP/HTAB)
  select HTML, including registered HTML-only routes. */* and equal effective quality also select HTML.
- Combine repeated Accept fields before negotiation. Empty comma-list members with a valid
  range are ignored; a comma-only list such as `,,` is not an empty header and returns 400.
- Most-specific matching media range determines each representation's quality:
  exact type before text/* before */*, then matching media parameters.
- q defaults to 1; accept 0 through 1 with at most three decimal places.
  Explicit q=0 excludes that representation even when a broader wildcard allows it.
- Among duplicate equally specific ranges, use the highest quality.
- Match media types and charset case-insensitively. Only charset=utf-8 is supplied;
  other media parameters do not match. Parameters after q are validated extensions.
- Malformed ranges, invalid parameters, duplicate parameter names and invalid q values
  reject the whole registered request with 400. Do not silently accept another valid
  list member. CR/LF or other whitespace is not HTTP OWS and does not gain the HTML default.
- Registered routes without a Markdown view negotiate HTML alone; return 406 when
  no available view is acceptable. Unregistered routes pass through unchanged.
- No media-type redirects, user-agent sniffing or HTML scraping.

## Responses

- Preserve query strings and public URLs. Next.js uses same-origin rewrites for
  Markdown; Astro and Nuxt respond directly from middleware without an internal URL.
- HEAD has GET's status and representation headers, without a response body.
- Preserve existing Vary tokens and append Accept case-insensitively on both
  representations and negotiated errors. Respect Vary: *.
- A Markdown view may declare vary as a list of trusted HTTP field names. Merge
  these into every handler response, including rejections, errors and HEAD,
  without case-insensitive duplicates. A declared * produces Vary: *.
  Validate and snapshot the list at handler construction; reject invalid names.
  Do not infer response Vary values from untrusted request headers.
- Preserve host rejection status, body, cookies and security/challenge headers.
- Negotiated responses use private, no-store. Astro, Nuxt, Go, ASP.NET Core, Spring, Laravel, Rails and Axum also enforce CDN-Cache-Control
  and Cloudflare-CDN-Cache-Control: no-store. No deployed CDN caching is certified.
- Host authorization runs before protected loading; exceptions fail closed with
  a generic 500. Never serialize authorization context automatically.
- Direct internal endpoints must authorize independently. Existing host denials
  are final; optional view authorization is an additional gate.
- Host applications own credentials, token issuance and protection wiring. Demo
  identity headers are not production authentication.
- Render explicit strings or asynchronous strings from shared data. Escape dynamic
  inline text with escapeMarkdownText only in inline-text contexts; URLs, code,
  tables and template source need their own validation/encoding. Do not compile
  untrusted template source.

## Framework limitations

Next.js 16.4.2 replaces Proxy Vary during downstream rendering. Markdown handlers
preserve Accept and host fields explicitly declared on the view. HTML still loses
Accept and the host's X-Example token, so the full contract gate remains failing.
No-store limits cache reuse only when all layers honor it. An agent's Markdown
Accept header alone does not prevent a cache from serving stored HTML before the
request reaches the origin. See the architecture decision.

Astro's earlier local runtime lost explicitly empty Accept before the app and
returned HTML 200, contrary to the former 400 requirement. Under the current local
HTML-default policy, losing that distinction no longer changes representation selection;
the HTTP fixture remains enabled with the approved expectation. Local dev/preview each
pass all 38 cases; actual edge/CDN behavior remains separate, unverified evidence. Published Astro alpha bytes
retain the old parser; no release was made. See [Astro architecture](../arch/ASTRO.md).

## Traceability



<!-- dotdotgod:traceability-links:start version=1 source=json-dotdotgod -->
<!-- generated: do not edit manually -->

### Traceability Links

- Implemented by:
  - [packages/next/src/negotiate.ts](../../packages/next/src/negotiate.ts)
  - [packages/next/src/response.ts](../../packages/next/src/response.ts)
  - [packages/next/src/handler.ts](../../packages/next/src/handler.ts)
  - [packages/next/src/proxy.ts](../../packages/next/src/proxy.ts)
  - [packages/next/src/escape.ts](../../packages/next/src/escape.ts)
  - [packages/astro/src/negotiate.ts](../../packages/astro/src/negotiate.ts)
  - [packages/astro/src/response.ts](../../packages/astro/src/response.ts)
  - [packages/astro/src/handler.ts](../../packages/astro/src/handler.ts)
  - [packages/astro/src/middleware.ts](../../packages/astro/src/middleware.ts)
  - [packages/astro/src/escape.ts](../../packages/astro/src/escape.ts)
  - [packages/nuxt/src/runtime/handler.ts](../../packages/nuxt/src/runtime/handler.ts)
  - [packages/nuxt/src/runtime/middleware.ts](../../packages/nuxt/src/runtime/middleware.ts)
  - [packages/nuxt/src/runtime/response.ts](../../packages/nuxt/src/runtime/response.ts)
  - [packages/nuxt/src/runtime/negotiate.ts](../../packages/nuxt/src/runtime/negotiate.ts)
  - [packages/nuxt/src/runtime/escape.ts](../../packages/nuxt/src/runtime/escape.ts)
  - [packages/nuxt/src/module.ts](../../packages/nuxt/src/module.ts)
  - [packages/go/negotiate.go](../../packages/go/negotiate.go)
  - [packages/go/response.go](../../packages/go/response.go)
  - [packages/go/handler.go](../../packages/go/handler.go)
  - [packages/go/escape.go](../../packages/go/escape.go)
  - [packages/aspnetcore/Negotiation.cs](../../packages/aspnetcore/Negotiation.cs)
  - [packages/aspnetcore/DocumentPolicy.cs](../../packages/aspnetcore/DocumentPolicy.cs)
  - [packages/aspnetcore/DocumentResult.cs](../../packages/aspnetcore/DocumentResult.cs)
  - [packages/spring/src/main/java/com/dotdotgod/markdownrender/DocumentFilter.java](../../packages/spring/src/main/java/com/dotdotgod/markdownrender/DocumentFilter.java)
  - [packages/spring/src/main/java/com/dotdotgod/markdownrender/DocumentRegistration.java](../../packages/spring/src/main/java/com/dotdotgod/markdownrender/DocumentRegistration.java)
  - [packages/spring/src/main/java/com/dotdotgod/markdownrender/MarkdownView.java](../../packages/spring/src/main/java/com/dotdotgod/markdownrender/MarkdownView.java)
  - [packages/spring/src/main/java/com/dotdotgod/markdownrender/Negotiation.java](../../packages/spring/src/main/java/com/dotdotgod/markdownrender/Negotiation.java)
  - [packages/laravel/src/Negotiation.php](../../packages/laravel/src/Negotiation.php)
  - [packages/laravel/src/DocumentRegistration.php](../../packages/laravel/src/DocumentRegistration.php)
  - [packages/laravel/src/RegisterDocuments.php](../../packages/laravel/src/RegisterDocuments.php)
  - [packages/laravel/src/MarkdownDocument.php](../../packages/laravel/src/MarkdownDocument.php)
  - [packages/laravel/src/ResponsePolicy.php](../../packages/laravel/src/ResponsePolicy.php)
  - [packages/laravel/src/MarkdownServiceProvider.php](../../packages/laravel/src/MarkdownServiceProvider.php)
  - [packages/rails/lib/dotdotgod/markdown_render.rb](../../packages/rails/lib/dotdotgod/markdown_render.rb)
  - [packages/rails/lib/dotdotgod/markdown_render/negotiation.rb](../../packages/rails/lib/dotdotgod/markdown_render/negotiation.rb)
  - [packages/rails/lib/dotdotgod/markdown_render/policy.rb](../../packages/rails/lib/dotdotgod/markdown_render/policy.rb)
  - [packages/rails/lib/dotdotgod/markdown_render/controller.rb](../../packages/rails/lib/dotdotgod/markdown_render/controller.rb)
  - [packages/axum/src/lib.rs](../../packages/axum/src/lib.rs)
  - [packages/axum/src/negotiate.rs](../../packages/axum/src/negotiate.rs)
  - [packages/axum/src/response.rs](../../packages/axum/src/response.rs)
- Verified by:
  - [packages/next/tests/http.test.mjs](../../packages/next/tests/http.test.mjs)
  - [packages/next/tests/proxy.test.mjs](../../packages/next/tests/proxy.test.mjs)
  - [tests/fixtures/http/accept.json](../../tests/fixtures/http/accept.json)
  - [tests/next.integration.test.mjs](../../tests/next.integration.test.mjs)
  - [docs/test/NEXTJS.md](../test/NEXTJS.md)
  - [packages/astro/tests/http.test.mjs](../../packages/astro/tests/http.test.mjs)
  - [tests/astro.integration.test.mjs](../../tests/astro.integration.test.mjs)
  - [tests/astro.package.smoke.test.mjs](../../tests/astro.package.smoke.test.mjs)
  - [docs/test/ASTRO.md](../test/ASTRO.md)
  - [packages/nuxt/tests/http.test.mjs](../../packages/nuxt/tests/http.test.mjs)
  - [packages/nuxt/tests/process.test.mjs](../../packages/nuxt/tests/process.test.mjs)
  - [tests/nuxt.integration.test.mjs](../../tests/nuxt.integration.test.mjs)
  - [tests/nuxt.package.smoke.test.mjs](../../tests/nuxt.package.smoke.test.mjs)
  - [docs/test/NUXT.md](../test/NUXT.md)
  - [packages/go/http_test.go](../../packages/go/http_test.go)
  - [packages/go/response_test.go](../../packages/go/response_test.go)
  - [packages/go/additional_test.go](../../packages/go/additional_test.go)
  - [examples/go/main_test.go](../../examples/go/main_test.go)
  - [tests/go.integration.test.mjs](../../tests/go.integration.test.mjs)
  - [tests/go.package.smoke.test.mjs](../../tests/go.package.smoke.test.mjs)
  - [docs/test/GO.md](../test/GO.md)
  - [packages/aspnetcore/tests/Program.cs](../../packages/aspnetcore/tests/Program.cs)
  - [tests/aspnetcore.integration.test.mjs](../../tests/aspnetcore.integration.test.mjs)
  - [tests/aspnetcore.assertions.mjs](../../tests/aspnetcore.assertions.mjs)
  - [tests/aspnetcore.package.smoke.test.mjs](../../tests/aspnetcore.package.smoke.test.mjs)
  - [docs/test/ASPNETCORE.md](../test/ASPNETCORE.md)
  - [packages/spring/src/test/java/com/dotdotgod/markdownrender/NegotiationTest.java](../../packages/spring/src/test/java/com/dotdotgod/markdownrender/NegotiationTest.java)
  - [packages/spring/src/test/java/com/dotdotgod/markdownrender/ResponseTest.java](../../packages/spring/src/test/java/com/dotdotgod/markdownrender/ResponseTest.java)
  - [examples/spring/src/test/java/local/example/HostTest.java](../../examples/spring/src/test/java/local/example/HostTest.java)
  - [tests/spring.audit.test.mjs](../../tests/spring.audit.test.mjs)
  - [tests/spring.integration.test.mjs](../../tests/spring.integration.test.mjs)
  - [tests/spring.package.smoke.test.mjs](../../tests/spring.package.smoke.test.mjs)
  - [docs/test/SPRING.md](../test/SPRING.md)
  - [packages/laravel/tests/run.php](../../packages/laravel/tests/run.php)
  - [tests/laravel.integration.test.mjs](../../tests/laravel.integration.test.mjs)
  - [tests/laravel.package.smoke.test.mjs](../../tests/laravel.package.smoke.test.mjs)
  - [docs/test/LARAVEL.md](../test/LARAVEL.md)
  - [packages/rails/test/http_test.rb](../../packages/rails/test/http_test.rb)
  - [tests/rails.integration.test.mjs](../../tests/rails.integration.test.mjs)
  - [tests/rails.assertions.mjs](../../tests/rails.assertions.mjs)
  - [tests/rails.package.smoke.test.mjs](../../tests/rails.package.smoke.test.mjs)
  - [docs/test/RAILS.md](../test/RAILS.md)
  - [packages/axum/tests/http.rs](../../packages/axum/tests/http.rs)
  - [examples/axum/tests/lifecycle.rs](../../examples/axum/tests/lifecycle.rs)
  - [tests/axum.audit.test.mjs](../../tests/axum.audit.test.mjs)
  - [tests/axum.integration.test.mjs](../../tests/axum.integration.test.mjs)
  - [tests/axum.package.smoke.test.mjs](../../tests/axum.package.smoke.test.mjs)
  - [docs/test/AXUM.md](../test/AXUM.md)
- Related docs:
  - [docs/arch/NEXTJS.md](../arch/NEXTJS.md)
  - [docs/authentication/README.md](../authentication/README.md)
  - [docs/arch/ASTRO.md](../arch/ASTRO.md)
  - [docs/arch/NUXT.md](../arch/NUXT.md)
  - [docs/arch/GO.md](../arch/GO.md)
  - [docs/arch/ASPNETCORE.md](../arch/ASPNETCORE.md)
  - [docs/arch/SPRING.md](../arch/SPRING.md)
  - [docs/arch/LARAVEL.md](../arch/LARAVEL.md)
  - [docs/arch/RAILS.md](../arch/RAILS.md)
  - [docs/arch/AXUM.md](../arch/AXUM.md)
- Design decisions:
  - [docs/arch/NEXTJS.md](../arch/NEXTJS.md)
  - [docs/arch/ASTRO.md](../arch/ASTRO.md)
  - [docs/arch/NUXT.md](../arch/NUXT.md)
  - [docs/arch/GO.md](../arch/GO.md)
  - [docs/arch/ASPNETCORE.md](../arch/ASPNETCORE.md)
  - [docs/arch/SPRING.md](../arch/SPRING.md)
  - [docs/arch/LARAVEL.md](../arch/LARAVEL.md)
  - [docs/arch/RAILS.md](../arch/RAILS.md)
  - [docs/arch/AXUM.md](../arch/AXUM.md)

<!-- dotdotgod:traceability-links:end -->

```json dotdotgod
{"kind":"spec","implementedBy":["packages/next/src/negotiate.ts","packages/next/src/response.ts","packages/next/src/handler.ts","packages/next/src/proxy.ts","packages/next/src/escape.ts","packages/astro/src/negotiate.ts","packages/astro/src/response.ts","packages/astro/src/handler.ts","packages/astro/src/middleware.ts","packages/astro/src/escape.ts","packages/nuxt/src/runtime/handler.ts","packages/nuxt/src/runtime/middleware.ts","packages/nuxt/src/runtime/response.ts","packages/nuxt/src/runtime/negotiate.ts","packages/nuxt/src/runtime/escape.ts","packages/nuxt/src/module.ts","packages/go/negotiate.go","packages/go/response.go","packages/go/handler.go","packages/go/escape.go","packages/aspnetcore/Negotiation.cs","packages/aspnetcore/DocumentPolicy.cs","packages/aspnetcore/DocumentResult.cs","packages/spring/src/main/java/com/dotdotgod/markdownrender/DocumentFilter.java","packages/spring/src/main/java/com/dotdotgod/markdownrender/DocumentRegistration.java","packages/spring/src/main/java/com/dotdotgod/markdownrender/MarkdownView.java","packages/spring/src/main/java/com/dotdotgod/markdownrender/Negotiation.java","packages/laravel/src/Negotiation.php","packages/laravel/src/DocumentRegistration.php","packages/laravel/src/RegisterDocuments.php","packages/laravel/src/MarkdownDocument.php","packages/laravel/src/ResponsePolicy.php","packages/laravel/src/MarkdownServiceProvider.php","packages/rails/lib/dotdotgod/markdown_render.rb","packages/rails/lib/dotdotgod/markdown_render/negotiation.rb","packages/rails/lib/dotdotgod/markdown_render/policy.rb","packages/rails/lib/dotdotgod/markdown_render/controller.rb","packages/axum/src/lib.rs","packages/axum/src/negotiate.rs","packages/axum/src/response.rs"],"verifiedBy":["packages/next/tests/http.test.mjs","packages/next/tests/proxy.test.mjs","tests/fixtures/http/accept.json","tests/next.integration.test.mjs","docs/test/NEXTJS.md","packages/astro/tests/http.test.mjs","tests/astro.integration.test.mjs","tests/astro.package.smoke.test.mjs","docs/test/ASTRO.md","packages/nuxt/tests/http.test.mjs","packages/nuxt/tests/process.test.mjs","tests/nuxt.integration.test.mjs","tests/nuxt.package.smoke.test.mjs","docs/test/NUXT.md","packages/go/http_test.go","packages/go/response_test.go","packages/go/additional_test.go","examples/go/main_test.go","tests/go.integration.test.mjs","tests/go.package.smoke.test.mjs","docs/test/GO.md","packages/aspnetcore/tests/Program.cs","tests/aspnetcore.integration.test.mjs","tests/aspnetcore.assertions.mjs","tests/aspnetcore.package.smoke.test.mjs","docs/test/ASPNETCORE.md","packages/spring/src/test/java/com/dotdotgod/markdownrender/NegotiationTest.java","packages/spring/src/test/java/com/dotdotgod/markdownrender/ResponseTest.java","examples/spring/src/test/java/local/example/HostTest.java","tests/spring.audit.test.mjs","tests/spring.integration.test.mjs","tests/spring.package.smoke.test.mjs","docs/test/SPRING.md","packages/laravel/tests/run.php","tests/laravel.integration.test.mjs","tests/laravel.package.smoke.test.mjs","docs/test/LARAVEL.md","packages/rails/test/http_test.rb","tests/rails.integration.test.mjs","tests/rails.assertions.mjs","tests/rails.package.smoke.test.mjs","docs/test/RAILS.md","packages/axum/tests/http.rs","examples/axum/tests/lifecycle.rs","tests/axum.audit.test.mjs","tests/axum.integration.test.mjs","tests/axum.package.smoke.test.mjs","docs/test/AXUM.md"],"relatedDocs":["docs/arch/NEXTJS.md","docs/authentication/README.md","docs/arch/ASTRO.md","docs/arch/NUXT.md","docs/arch/GO.md","docs/arch/ASPNETCORE.md","docs/arch/SPRING.md","docs/arch/LARAVEL.md","docs/arch/RAILS.md","docs/arch/AXUM.md"],"designDecisions":["docs/arch/NEXTJS.md","docs/arch/ASTRO.md","docs/arch/NUXT.md","docs/arch/GO.md","docs/arch/ASPNETCORE.md","docs/arch/SPRING.md","docs/arch/LARAVEL.md","docs/arch/RAILS.md","docs/arch/AXUM.md"]}
```
