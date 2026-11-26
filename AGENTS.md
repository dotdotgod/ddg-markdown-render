# AGENTS.md

Canonical instructions for AI coding agents working in this repository.

## Project

- Name: ddg-markdown-render
- Purpose: Framework libraries that serve HTML or explicit Markdown views at the same public URL through mandatory Accept negotiation.
- Distribution: Fully open source under Apache-2.0 (see LICENSE), covering project-authored library and adapter code, examples, tests and documentation unless otherwise noted. Preserve third-party licenses and attribution notices; use Apache-2.0 in future package license metadata.
- Initial target: Next.js 16.4.2 App Router, React 19.3.1, Node.js 22, TypeScript 5.9.3 and pnpm 11.25.0.
- Status: The approved public npm submissions are Next and Astro 0.1.0-alpha.1 and Reader 0.1.0-alpha.0. Reader real-browser, mobile and assistive-technology coverage remains incomplete. Astro alpha release requires a clean library-plus-Astro consumer audit; audit optional Cloudflare tooling separately. Stable/latest promotion and application deployments are not approved. Preserve Q1–Q10 decisions; the local refresh uses upstream Cloudflare tools without the unapproved Q11 override.
- Remaining adapters: local development only is approved. Nuxt Node SSR remains private; the required-consumer audit gate fails on minimatch. Keep it enabled. Do not publish, create remotes, stage/commit/push or deploy as part of this local program. MVC+Razor Pages scope is confirmed.
- Go local adapter: standard-library net/http, Go 1.27.3, unpublished ddg.local/markdown-render identity. Run native go test/race/vet/govulncheck in packages/go and examples/go, plus tests/go.integration.test.mjs and tests/go.package.smoke.test.mjs. Public module path/tag/sumdb verification is deferred.
- ASP.NET Core local adapter: both MVC and Razor Pages, SDK10.0.402/runtime10.0.13 pinned locally. Run packages/aspnetcore/tests console assertions and tests/aspnetcore.integration.test.mjs plus tests/aspnetcore.package.smoke.test.mjs with the selected SDK in PATH/DOTNET_ROOT; normal NuGet audit does not certify shared runtime/OS. NuGet publication remains deferred.
- Spring MVC local adapter: JDK21.0.13/Maven3.9.16, Boot4.1.2/Framework7.0.10/Security7.1.2/Tomcat11.0.27. Run packages/spring JUnit and examples/spring real-context MockMvc plus tests/spring.audit.test.mjs, tests/spring.integration.test.mjs and tests/spring.package.smoke.test.mjs with temporary SDK/cache paths. OSV exact-graph checks do not certify JDK/OS/plugins/reachability; Central publication is deferred.
- Laravel local adapter: package PHP >=8.4.1 <8.5; use the exact test baseline in `docs/test/LARAVEL.md`. Run packages/laravel/tests/run.php and tests/laravel.integration.test.mjs plus tests/laravel.package.smoke.test.mjs with temporary PHP/Composer PATH. RequestHandled requires cooperative listener order or terminal host finalization; audit the locked host and the fresh ZIP consumer independently. Packagist publication remains deferred.
- Rails local adapter: Ruby3.4.12/Bundler4.0.23, Rails components8.1.4/Rack3.2.7/Puma8.0.2. Run packages/rails bundle exec rake test and tests/rails.integration.test.mjs plus tests/rails.package.smoke.test.mjs using temporary Ruby/GEM_HOME. Host direct request.accepts/fresh_when short-circuits remain explicit limits; normal bundle update json is needed if fresh resolution selects vulnerable default json. RubyGems publication remains deferred.
- Axum local adapter: Rust/Cargo1.99.1, Axum0.8.9/Tokio1.54.1/Tower0.5.3, publish=false. Run both crates fmt/test debug+release/clippy/audit and tests/axum.audit.test.mjs, tests/axum.integration.test.mjs, tests/axum.package.smoke.test.mjs with temporary Rust homes. Lock audits include dev dependencies; public crates.io publication/restore is deferred.
- Stable-release blocker: Next replaces Proxy Vary on HTML responses; retain the failing integration gate. The alpha is limited to documented no-store operation and does not claim full HTTP/CDN compliance. Do not patch framework internals or silently weaken requirements.

## Working Rules

- Read existing code and docs before changing behavior.
- Keep changes scoped to the user's request.
- Preserve user edits and unrelated dirty worktree changes.
- Prefer existing local patterns over introducing new abstractions.
- Update docs when behavior, architecture, or test strategy changes.
- When using the dotdotgod CLI, run `dotdotgod validate` after docs changes and follow its traceability guidance for behavior specs.

## dotdotgod

dotdotgod is a project memory CLI for AI agents.

Use `dotdotgod --help` to discover available project-memory commands and their usage.

## Commands

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm test:package
pnpm dev:example
pnpm test:integration
pnpm test:dev
pnpm test:astro
pnpm typecheck:astro
pnpm test:astro:package
pnpm test:astro:dev
pnpm test:astro:integration
pnpm test:nuxt
pnpm typecheck:nuxt
pnpm test:nuxt:dev
pnpm test:nuxt:integration
pnpm test:nuxt:package
dotdotgod validate . --include-local-memory
```

Integration tests copy the example into isolated temporary apps and clean up their own servers and artifacts. Do not stop the user's dev server.
The Next final Vary gate still fails on HTML in both modes; Markdown preserves declared fields. Current local policy defaults absent/empty/SP-HTAB-only Accept to HTML across all adapters, including HTML-only routes; comma-only/malformed input remains 400 and host authorization stays first. The shared fixture has 38 cases; policy-change parser/server/artifact regressions pass. See `docs/test/README.md` for the local patch-line refresh and dated audit evidence. The October Nuxt deepmerge advisory was withdrawn 2026-11-16; the Laravel pre-refresh lock used mime 8.1.7. Keep all audit assertions enabled; do not add ignores or bypasses. Astro's historical lost-empty-header 400 mismatch is superseded locally, not proof of edge/CDN compatibility. Keep the HTTP fixtures enabled. Published Next/Astro 0.1.0-alpha.0 bytes remain unchanged; the new 0.1.0-alpha.1 submissions include the HTML default. Do not resubmit the same versions. Q11 overrides and unrelated dependency changes remain deferred. Workspace Node baseline is >=22.23.4 <23.

## Documentation Map

- `docs/spec/`: product behavior, API contracts, user-facing requirements.
- `docs/test/`: test strategy, regression cases, manual verification notes.
- `docs/arch/`: architecture decisions, code conventions, module boundaries, data flow, infrastructure/runtime dependencies, integration boundaries, and migration design.
- `docs/`: all directories use kebab-case; all markdown file names use UPPER_SNAKE_CASE, including `README.md`.
- `docs/`: prefer keeping individual markdown files under the configured markdown validation budgets (default 200 lines and 10,000 characters); split larger docs into focused UPPER_SNAKE_CASE files and keep `README.md` as the index/overview unless a narrow size-check exception is configured.
- `docs/`: when adding, renaming, splitting, moving, or archiving docs, update the nearest relevant `README.md` index/table of contents in the same change.
- `docs/`: each docs subdirectory `README.md` acts as the local table of contents; list important files, task directories, status, and a one-line purpose for each entry.
- `docs/`: start small with a single focused markdown file; when one domain grows into multiple docs, promote it to `docs/<area>/<domain>/README.md` plus related UPPER_SNAKE_CASE files in that directory.
- `docs/arch/`: code conventions may start as `CODE_CONVENTIONS.md`; when they grow across multiple topics, use `docs/arch/conventions/README.md` as the index with supporting UPPER_SNAKE_CASE files.
- `docs/plan/`: local active implementation plans. Create one kebab-case directory per task (`docs/plan/<task-slug>/`), keep the task overview/index in that directory's `README.md`, and add supporting UPPER_SNAKE_CASE plan files alongside it. Ignored by git by default.
- `docs/archive/`: local completed plans, temporary reports, historical notes, payload captures. Move completed plan task directories to `docs/archive/plan/<task-slug>/`; put temporary reports and investigations under `docs/archive/report/<report-slug>/`. Ignored by git by default.

## Agent-Specific Entrypoints

- `CLAUDE.md` imports this file with `@AGENTS.md`.
- `CODEX.md` points users to this file.

Keep long-lived instructions here so agent-specific files do not drift.
