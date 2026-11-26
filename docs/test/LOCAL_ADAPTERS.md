# Local adapter implementation verification

Status: seven additional adapters implemented and locally accepted on 2026-10-25.
This is development/artifact verification, not public native-package publication,
universal host compatibility, full-workspace security clearance or deployment certification.
All project-authored code/examples/tests/docs are Apache-2.0.

## Historical local policy regression (2026-10-28 UTC)

The current local [contract](../spec/HTTP_CONTRACT.md) defaults absent/empty/
SP-HTAB-only Accept to HTML, including HTML-only routes. Comma-only/malformed400,
q=0/406 and prior host authorization remain. The38-case policy regressions pass;
the October audit failures below were separate enabled gates. Published Next/Astro alpha
artifacts have not changed or been republished.

| Adapter | Native/unit evidence | Real server and independent artifact evidence | Security boundary |
| --- | --- | --- | --- |
| [Nuxt](NUXT.md) | 57 tests; library/server/Vue types pass | Dev/production47 nodes each; tarball import/types/build/HTTP work | Fresh required-consumer G5 fails: deepmerge low; locked node-forge unchanged |
| [Go](GO.md) | Library81/example45 nodes; race/vet pass | go-run/built HTTP + independent versioned file-module consumer87 nodes pass | No dependency change; earlier govulncheck snapshot is separate |
| [ASP.NET Core](ASPNETCORE.md) | 125 assertions, MVC and Razor Pages | Debug91 + Release91 + independent nupkg91 =273 pass | Enabled NuGet audit clean; shared-runtime patch evidence separate |
| [Spring MVC](SPRING.md) | JUnit47 + real-context MockMvc3 pass | Classes/JAR/independent Maven/audit144 nodes pass | OSV exact-coordinate queries clean; not reachability/JDK/OS/plugin scans |
| [Laravel](LARAVEL.md) | Current-source PHP150 assertions pass | HTTP policy passes both SAPIs/ZIP consumer;140 nodes,138 pass/2 audit failures | Locked symfony/mime 8.1.7 audit failed; fresh consumer clean |
| [Rails](RAILS.md) | Minitest46 runs/161 assertions pass | Puma dev46 + production46 + installed-gem46 =138 pass; actual payload checked | Resolved graphs clean after normal bundle update json |
| [Axum](AXUM.md) | Library7/host2 debug/release tests; fmt/Clippy pass | Native + independent sparse-registry consumer + audit186 nodes pass | Library32/host50/consumer50 lock entries clean, including dev dependencies |

Counts include parent/subtest nodes where indicated; they are not a single combined
coverage metric. The earlier2026-10-25 snapshot used34 fixtures. The current38-case
suite changes only the approved empty-input expectation and adds OWS/HTML-only/
comma-list coverage; nonempty malformed syntax and authorization remain strict.
Package checks inspect actual local artifacts and consume them outside the workspace
without source/path fallback; development examples may separately use normal local links.

## October 2026 blockers and historical failures

- Next52 units/types/local tarball checks pass. Dev/production still pass7/8 groups;
  final HTML Vary is the only failing group. The full gate remains enabled.
- Astro47 units/types/local package checks pass; library-plus-Astro audit is zero.
  Dev/preview each pass47 nodes,8/8 groups and38/38 cases. The old empty-header
  400-vs200 mismatch is historical; neither published bytes nor edge/CDN evidence changed.
- The fresh Nuxt tarball audit exited 1 on deepmerge GHSA-gcqx-w48m-w2h4:
  eight affected labels, one root; the advisory was withdrawn on 2026-11-16.
  That October consumer resolved node-forge 1.4.1; the October workspace still
  locked 1.4.0 (GHSA-86w9-cpqp-85rv). See [current Nuxt verification](NUXT.md).
- The October Laravel host lock failed audit on symfony/mime 8.1.7
  GHSA-vqc8-7275-q272 / CVE-2026-45070 (reported2026-10-28, fixed>=8.1.10).
  Both native HTTP matrices and the fresh ZIP/FPM consumer pass; only the locked
  SAPI audit boundaries fail. No assertion was ignored or dependency updated.
- The earlier workspace audit had node-forge high1 plus optional Cloudflare
  Miniflare → undici high1/moderate2. See [current tooling evidence](ASTRO_RELEASING.md).
  Fresh-consumer findings must not be conflated with historical workspace findings.
- Rails fresh dependency resolution can select vulnerable default json2.9.1
  (CVE-2026-54696). Ordinary bundle update json precedes clean required/host
  consumer audits; this is not a claim that the library pins or fixes Ruby defaults.

## Reproduction and support scope

Use each linked guide for its native commands, exact versions and host setup.
Node22.23.4/pnpm11.25.0 are used for JS and Node-based HTTP/artifact harnesses.
October native baselines: Go1.27.3; .NET SDK10.0.402/runtime10.0.13; JDK21.0.13/Maven3.9.16;
PHP8.4.27/Composer2.10.3; Ruby3.4.12/Bundler4.0.23; Rust/Cargo1.99.1.
SDKs/cache installs were project-local or temporary, not global upgrades. Temporary
paths from a verification session are not durable prerequisites: select an equivalent
verified toolchain explicitly. No root multi-language build system was introduced.

Hosts still own credentials, permissions, exception redaction and stream cleanup.
Nuxt direct-send errors require host finalization; Laravel requires listener ordering
or terminal host cooperation; Rails direct Accept readers/early freshness helpers
remain explicit limits. Native after-response policy cannot retroactively prevent loads.
Future-drop/cooperative cancellation is not universal HTTP-disconnect cancellation.

Tests isolate applications/build targets/caches, reserve random loopback ports and
clean owned process groups. The existing Next server127.0.0.1:3000/PID19750 was preserved.
No new remote repository, staging/commit/push, package publication, namespace/signing
setup, real auth provider, browser/CDN testing or application hosting was performed.
Git is initialized locally on main with no commits or remotes. Public identity and
anonymous public registry restoration remain separate release work.
