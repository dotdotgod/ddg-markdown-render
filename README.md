# ddg-markdown-render

Framework libraries by dotdotgod for serving HTML or raw Markdown at the same
public URL through mandatory HTTP Accept negotiation. Normal browser requests
keep their HTML behavior; Markdown uses explicit templates and shared authorized
data rather than HTML scraping.

## Status and scope

Next.js and Astro have experimental npm alpha releases. The recorded 2026-10-25
Next metadata check returned 200, with alpha and latest both pointing to
0.1.0-alpha.0; this is not stable/latest approval or a public-install verification.
See the [release guide](docs/test/RELEASING.md). The seven additional adapters have
local implementation and independent artifact-consumer checks, not public releases.
See the [local completion and remaining gates](docs/test/LOCAL_ADAPTERS.md).
The HTTP helper tests and production build pass. Markdown handlers preserve
Accept and explicitly declared host Vary fields with private, no-store responses.
**Not production-ready:** Next.js still replaces Proxy Vary on HTML responses;
the full integration release gate fails.
See the [blocker and integration design](docs/arch/NEXTJS.md). Stable/latest
publication and deployments still require separate approval.

- Next.js App Router and an experimental Astro + Cloudflare Workers adapter are
  implemented. Astro 0.1.0-alpha.0 is public and @alpha consumer installation
  is verified, including a clean library-plus-Astro audit. An unintended latest tag
  also points to the alpha; removal is blocked by npm E403 and remains pending.
  Published alpha retains the old empty-header parser. Current local source defaults
  empty/SP-HTAB-only Accept to HTML; local dev/preview each pass all38 fixtures.
  The local example uses updated upstream Cloudflare tools; its separate consumer audit
  passed. This is not edge/CDN certification.
  See [Astro release status](docs/test/ASTRO_RELEASING.md).
  Normal text/html and text/markdown negotiation works in local dev/preview.
  See [Astro verification](docs/test/ASTRO.md).
- A private [Nuxt Node SSR adapter](packages/nuxt/README.md) is implemented locally.
  The workspace and required-consumer audits still fail on one moderate minimatch
  advisory. The October deepmerge advisory was withdrawn on 2026-11-16.
  See [Nuxt verification](docs/test/NUXT.md).
- A local [Go net/http adapter](packages/go/README.md) implements typed shared-loader
  HTML/Markdown views without external runtime dependencies. Real go-run/built HTTP,
  race checks and independent local module-proxy consumption pass; public module
  identity/publication remain deferred. See [Go verification](docs/test/GO.md).
- A local [ASP.NET Core adapter](packages/aspnetcore/README.md) supports MVC and Razor Pages
  on SDK10.0.402/runtime10.0.13. Native Kestrel and independent nupkg checks pass;
  public NuGet publication is deferred. See [verification](docs/test/ASPNETCORE.md).
- A local [Spring MVC adapter](packages/spring/README.md) retains native host security,
  views and Servlet streaming. Real Tomcat and independent JAR/source/Javadoc checks
  pass; Central namespace/signing/publication remain deferred. See [verification](docs/test/SPRING.md).
- A local [Laravel adapter](packages/laravel/README.md) preserves native auth/can/bindings,
  Blade views and streams. Built-in/FPM and independent Composer archive checks
  passed, including separate locked-host and fresh-consumer audits. Listener-order
  cooperation is required and Packagist publication remains deferred.
  See [verification](docs/test/LARAVEL.md).
- A local [Rails adapter](packages/rails/README.md) retains host callbacks, ERB layouts
  and Rack body ownership. Puma and independent installed-gem checks pass within
  documented Accept/conditional-response limits. See [verification](docs/test/RAILS.md).
- A local [Axum adapter](packages/axum/README.md) preserves native host extractors and
  response bodies. Rust debug/release and fresh sparse-registry artifact consumption
  are verified; public crates.io work remains deferred. See [verification](docs/test/AXUM.md).
- Use framework-specific adapters with a common HTTP contract and test fixtures,
  rather than a cross-language runtime.
- Hosts retain authentication, authorization and credential ownership. Markdown
  views and generated endpoints must respect the host access policy.
- Initial baseline: Node.js 22, Next.js 16.4.2, React 19.3.1, TypeScript 5.9.3
  and pnpm 11.25.0. The workspace now requires Node.js >=22.23.4 <23;
  JS adapters were rechecked on 22.23.4. See framework guides for pinned native toolchains.
- In current local source, absent/empty/SP-HTAB-only Accept selects HTML. Comma-only
  lists and other malformed input return 400; no acceptable representation returns 406.
  Host authorization still runs first. Published Next/Astro alpha bytes are unchanged.
  See the [HTTP contract](docs/spec/HTTP_CONTRACT.md).
  Other proposed package names are not reserved.

## Development

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm test:package
pnpm dev:example
```

The [Next.js example](examples/next/README.md) serves HTML or Markdown from the
same URL. [Verification commands and current results](docs/test/NEXTJS.md) include
the failing final-header gate; this is an experimental alpha, not a stable adapter.
For Astro use pnpm test:astro, pnpm typecheck:astro, pnpm test:astro:package and
pnpm dev:astro. Astro dev/integration keeps the empty-header fixture with the newly
approved HTML expectation; both modes pass38/38 cases. Next HTML Vary still prevents an all-HTTP-gates-pass claim.
For private Nuxt use pnpm test:nuxt, pnpm typecheck:nuxt, pnpm test:nuxt:dev,
pnpm test:nuxt:integration and pnpm test:nuxt:package. The last command checks both functional packaging and the required-consumer audit.

## Repository

- [Next.js library](packages/next/README.md): negotiation, response and Proxy helpers.
- [Next.js example](examples/next/README.md): explicit views, shared loaders and host-policy examples.
- [Astro library](packages/astro/README.md): explicit views; local HTML-default policy differs from the unchanged published alpha.
- [Astro Workers example](examples/astro-cloudflare/README.md): on-demand host policy and local workerd.
- [Axum library](packages/axum/README.md): explicit generic views and native response policy.
- [Axum example](examples/axum/README.md): authorized extractors and shared safe HTML/Markdown data.
- `tests/fixtures/http/`: portable JSON acceptance cases.
- [Nuxt library](packages/nuxt/README.md): private local implementation with strict raw Accept and host policy.
- [Nuxt example](examples/nuxt/README.md): explicit Vue SSR/Markdown shared authorized data.
- [Go library](packages/go/README.md): local standard-library adapter and native response policy.
- [Go example](examples/go/README.md): shared authorized HTML/Markdown data and explicit registration.
- [ASP.NET Core library](packages/aspnetcore/README.md): deferred native MVC/Pages results and response policy.
- [ASP.NET Core example](examples/aspnetcore/README.md): native views/layouts and host authentication/filter examples.
- [Rails library](packages/rails/README.md): local opt-in action integration and native Rack response policy.
- [Rails example](examples/rails/README.md): existing ERB layout, host callbacks and ordinary Puma.
- [Spring MVC library](packages/spring/README.md): explicit deferred View and registered response policy.
- [Spring example](examples/spring/README.md): native Boot/security/View and Servlet dispatch examples.
- [Laravel library](packages/laravel/README.md): native explicit Responsable and response policy.
- [Laravel example](examples/laravel/README.md): native host security/Blade/FPM and terminal cooperation.
- `tests/`: isolated framework HTTP and external artifact-consumer tests.

## License

This project is fully open source under the [Apache License, Version 2.0](LICENSE)
(SPDX: `Apache-2.0`). Unless otherwise noted, this covers project-authored library
and adapter code, examples, tests and documentation. Third-party material retains
its own license and attribution notices.

## Documentation

- [Documentation map](docs/README.md)
- [Specifications](docs/spec/README.md)
- [Authentication integration](docs/authentication/README.md): web sessions, agent OAuth/Bearer and optional MCP Resources.
- [Architecture](docs/arch/README.md)
- [Verification](docs/test/README.md)
- [Agent instructions](AGENTS.md)

Active plans are local memory under `docs/plan/`, ignored by Git by default.
The local plan index records the imported bootstrap plan and its source.

## Documentation checks

With the dotdotgod CLI installed:

```bash
dotdotgod validate . --include-local-memory
```
