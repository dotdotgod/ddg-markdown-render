# Tests

Use this area for test strategy, coverage notes, regression cases, and manual verification records.

**2026-11-26 local security refresh.** Frozen JS install passed; the workspace
production audit and Nuxt’s required tarball audit still fail on one moderate
minimatch advisory. Next’s HTML Vary gate also remains enabled and failing.
The isolated Next, Astro core and Astro + Cloudflare consumer audits and the
Laravel locked-host and fresh ZIP audits passed. Published alpha bytes were not
changed. See the linked guides for exact scope and dated evidence.

- [Markdown Reader](READER.md): local units/artifacts/browser evidence and remaining real-device gates.

- [Local adapter completion](LOCAL_ADAPTERS.md): final seven-adapter evidence, enabled failures,
  security scopes and local-only artifact/host integration limits.

- [Next.js](NEXTJS.md): unit, type and real-server verification commands; the
  Markdown Vary/no-store checks pass, while the HTML Vary release gate fails in
  both dev and production. Includes
  a [host-authentication acceptance checklist](NEXTJS.md#host-authentication-acceptance-checklist)
  for future session, OAuth and optional MCP integrations; these providers are not certified.
- [Astro](ASTRO.md): local missing/empty/OWS HTML defaults and refreshed workerd/package
  regression status; historical alpha empty-header mismatch is recorded separately.
- [Nuxt](NUXT.md): local unit/types/dev/production and external tarball HTTP checks;
  local dependency and required-consumer audit evidence; October’s deepmerge advisory was withdrawn.
- [Go](GO.md): strict fixtures, native writer/HEAD, race/cancellation, actual go-run
  and built servers, independent file-module proxy consumer and vulnerability checks.
- [ASP.NET Core](ASPNETCORE.md): MVC and Razor Pages strict fixtures, native Kestrel
  Debug/Release, cancellation/filters/HEAD and independent nupkg consumer/audit.
- [Spring MVC](SPRING.md): JUnit/real-context MockMvc, classes/Boot-JAR raw HTTP,
  native Servlet/HEAD/stream regressions and independent Maven artifact/OSV checks.
- [Laravel](LARAVEL.md): PHP unit/native built-in/FPM full raw HTTP, listener/terminal
  cooperation, config-cache/discovery, and separate locked-host and fresh-consumer audits.
- [Rails](RAILS.md): Minitest/public format/HEAD/file regressions, real Puma modes,
  conditional validators, independent .gem consumption and separate dependency audits.
- [Axum](AXUM.md): strict fixtures, native Tower/HEAD/body/cancellation, debug/release
  wire tests, exact .crate/fresh sparse-registry consumer and lock audits.
- [Next publication](RELEASING.md): package-boundary smoke test, alpha-only publishing
  commands and current registry status.
- [Astro publication](ASTRO_RELEASING.md): public alpha release checks, clean
  library-consumer audit, separate local Cloudflare tooling evidence and registry status.
