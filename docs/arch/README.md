# Architecture

Use this area for architecture decisions, code conventions, module boundaries, data flow notes, infrastructure/runtime dependencies, integration boundaries, and migration design.

- [Markdown Reader](READER.md): local site/extension modal, safe token DOM and compatibility limits.
- [Next.js](NEXTJS.md): experimental adapter, manual routing, host policy
  boundaries, explicit Markdown Vary fields and the unresolved HTML Vary blocker.
- [Astro + Cloudflare Workers](ASTRO.md): host composition, explicit views and local
  HTML-default policy versus the unchanged published-alpha empty-header record.
- [Nuxt Node SSR](NUXT.md): server-only composition, final Nitro/error hooks,
  private tarball boundary and required-tooling security blocker.
- [Go net/http](GO.md): typed authorized views, commitment-aware streaming writer
  and local versioned module-proxy boundary.
- [ASP.NET Core](ASPNETCORE.md): deferred MVC/PageResult integration, native host filters,
  final OnStarting policy and independent nupkg boundary.
- [Spring MVC](SPRING.md): deferred native View, host method-security ordering,
  commitment-aware Servlet policy and independent Maven JAR boundary.
- [Laravel](LARAVEL.md): native Responsable/auth/bindings, cooperating RequestHandled or
  terminal host finalization, native PHP/FPM and Composer artifact boundary.
- [Rails](RAILS.md): public action-scoped format integration, native host policy,
  pre-validator Rack response handling and independent installed-gem boundary.
- [Axum](AXUM.md): native host extractors, generic owned-future views, untouched response
  bodies and fresh sparse-registry crate consumption.
