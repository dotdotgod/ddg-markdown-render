# Docs

This directory keeps project knowledge close to the code.

## Project status

The initial Next.js feasibility spike is implemented under Apache-2.0.
Implementation and npm alpha publication are approved; stable/latest publication
and deployment are not. Markdown responses
preserve explicitly declared Vary fields and use private, no-store. The HTML Vary
contract remains blocked by framework header replacement in dev and production.
The experimental Astro + Cloudflare Workers adapter implements same-URL negotiation.
Current local source defaults absent/empty/SP-HTAB-only Accept to HTML across all adapters;
38-fixture policy regressions pass. Next/Astro 0.1.0-alpha.1 includes this policy; 0.1.0-alpha.0 retains the earlier parser. Neither old nor new local results certify deployed CDN behavior. Nuxt is private
and functionally verified locally; minimatch still blocks its required-consumer audit.
Laravel locked-host and ZIP consumer audits passed after the 2026-11-26 refresh.
The seven-adapter program completed local implementation and artifact checks only,
within documented host-composition boundaries. No new public native packages or
application deployments are certified; existing HTTP/security failures remain enabled.

- [Markdown Reader](arch/READER.md): experimental npm alpha for the extension/site reading modal; [verification](test/READER.md).
- [Local adapter completion](test/LOCAL_ADAPTERS.md): seven-adapter local evidence and unresolved HTTP/security gates.
- [HTTP contract](spec/HTTP_CONTRACT.md): negotiation, response and access rules.
- [Next.js architecture](arch/NEXTJS.md): boundaries, tested baseline and release blocker.
- [Next.js verification](test/NEXTJS.md): commands, evidence and unverified scope.
- [Astro architecture](arch/ASTRO.md): outer host-policy wrapper, request locals and response decisions.
- [Astro verification](test/ASTRO.md):38-case local HTML defaults and packaging; historical alpha mismatch remains separate.
- [Astro alpha publication](test/ASTRO_RELEASING.md): public @alpha install and consumer audit verified; unintended latest-tag removal blocked by E403; local optional-tooling audit is separate and passed after the upstream refresh.
- [Nuxt architecture](arch/NUXT.md): server-only host composition and official Nitro response/error integration.
- [Nuxt verification](test/NUXT.md): local functional checks and failing required-consumer security gate.
- [Go architecture](arch/GO.md): net/http host composition, streaming commitment and local module boundary.
- [Go verification](test/GO.md): raw HTTP/race/cancellation and independent source artifact consumer.
- [ASP.NET Core architecture](arch/ASPNETCORE.md): deferred MVC/PageResult integration and native filter/security boundaries.
- [ASP.NET Core verification](test/ASPNETCORE.md): current .NET10 patch, real Kestrel and independent nupkg checks.
- [Spring MVC architecture](arch/SPRING.md): native security/deferred View and Servlet response policy.
- [Spring MVC verification](test/SPRING.md): real Tomcat, independent JAR/source/Javadoc and exact-graph OSV checks.
- [Laravel architecture](arch/LARAVEL.md): native host policy, Responsable and listener/terminal cooperation.
- [Laravel verification](test/LARAVEL.md): built-in/FPM, real Composer ZIP and configuration-cache checks.
- [Axum architecture](arch/AXUM.md): native extractor ordering, typed views and header-only body preservation.
- [Axum verification](test/AXUM.md): native debug/release, sparse-registry crate and lock audit evidence.
- [Rails architecture](arch/RAILS.md): action-scoped public format integration and native Rack policy.
- [Rails verification](test/RAILS.md): Puma modes, strict fixtures and independent .gem/audit evidence.
- [Alpha publication](test/RELEASING.md): package checks, registry steps and release status.
- [Authentication integration](authentication/README.md): choose web sessions,
  agent OAuth/Bearer or optional MCP Resources; follow host implementation steps
  and acceptance checks. Production provider and MCP integrations remain unverified.

The original bootstrap plan and confirmed Q1–Q6 decisions remain in local plans.

## Naming

- All directories under `docs/` use kebab-case.
- All markdown file names under `docs/` use UPPER_SNAKE_CASE, including `README.md`.
- Prefer keeping individual markdown files under the configured markdown validation budgets (default 200 lines and 10,000 characters); split larger docs into focused UPPER_SNAKE_CASE files and keep `README.md` as the index/overview unless a narrow size-check exception is configured.

## Indexing

- When adding, renaming, splitting, moving, or archiving docs, update the nearest relevant `README.md` index/table of contents in the same change.
- Each docs subdirectory `README.md` acts as the local table of contents; list important files, task directories, status, and a one-line purpose for each entry.
- Start small with a single focused markdown file; when one domain grows into multiple docs, promote it to `docs/<area>/<domain>/README.md` plus related UPPER_SNAKE_CASE files in that directory.

## Map

- `spec/`: product behavior, API contracts, user-facing requirements.
- `test/`: test strategy, regression cases, manual verification notes.
- [Authentication](authentication/README.md): shared integration guides and security boundaries.
- `arch/`: architecture decisions, code conventions, module boundaries, data flow, infrastructure/runtime dependencies, integration boundaries, and migration design.
- `plan/`: local active implementation plans. Create one kebab-case directory per task (`plan/<task-slug>/`), keep the task overview/index in that directory's `README.md`, and add supporting UPPER_SNAKE_CASE plan files alongside it. Ignored by git by default.
- `archive/`: local completed plans, temporary reports, historical notes, payload captures. Move completed plan task directories to `archive/plan/<task-slug>/`; put temporary reports and investigations under `archive/report/<report-slug>/`. Ignored by git by default.
