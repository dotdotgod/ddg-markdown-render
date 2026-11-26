# ASP.NET Core verification

Status: local MVC **and Razor Pages** policy, native Kestrel and independent
nupkg consumer regressions verified on2026-10-28UTC. SDK10.0.402, shared ASP.NET Core/runtime10.0.13, net10.0.
No public package, remote Git operation or application deployment was performed.

## Commands

Use the pinned SDK in PATH and DOTNET_ROOT; use temporary HOME/DOTNET_CLI_HOME,
NUGET_PACKAGES, NUGET_HTTP_CACHE_PATH and TMPDIR. No global SDK/workload changes.
NuGetAudit stays true/all. From the indicated project directories:

```bash
# packages/aspnetcore and examples/aspnetcore:
dotnet restore
dotnet build --no-restore -c Release -p:UseSharedCompilation=false
dotnet list package --vulnerable --include-transitive --format json
# packages/aspnetcore/tests:
dotnet run -c Release -p:UseSharedCompilation=false
# root, Node22.23.4:
node --test tests/aspnetcore.integration.test.mjs
node --test tests/aspnetcore.package.smoke.test.mjs
```

## Local policy regression (2026-10-28 UTC)

Current local [policy](../spec/HTTP_CONTRACT.md) selects HTML for absent/empty/
SP-HTAB-only Accept, including HTML-only routes. Comma-only/malformed400, q=0/406
and host authorization precedence are unchanged. The38-case suite passes in both
families and artifact consumers; the separately labeled package hash is pre-policy.

| Check | Result |
| --- | --- |
| Console unit/native middleware tests | 125 assertions, exit0; all38 fixtures plus pure blank/invalid-input boundaries |
| Library and host Release builds | exit0, 0 warnings/0 errors |
| Actual Debug/Development Kestrel | 91 nodes,14 groups; both families pass all38 raw fixtures |
| Actual Release/Production Kestrel | same91 nodes/14 groups, exit0 |
| Independent nupkg consumer | same91 nodes/full matrix after restore/audit/build, exit0 |
| Combined real-server/package command | 273/273 nodes, no skips, exit0 |
| Library/example/consumer NuGet audit | exit0, no known NuGet dependency findings |

No external test-platform packages are necessary: console assertions exercise the
native middleware/results, then real Kestrel tests cover framework lifecycle. Native
views/layouts run rather than mocked HTTP handlers. No fixture expectations were relaxed.

## Coverage and limits

- Same URL mandatory Accept; MVC and Pages public/protected/host-only/HTML-only,
  native route/query values, inline escaping, repeated Accept, absent versus empty.
- Current 38-case fixture suite on each family/mode/artifact consumer. Whole-header
  malformed syntax400, unavailable406, ASCII token/absolute regex/OWS-only parser tests.
  Direct CR/LF/Unicode whitespace and invalid Vary/null/non-ASCII declarations reject.
- Host native authentication challenge401 and resource403 precede loading for either
  view, including malformed Accept. Optional gate deny/throw covers both views.
  Native resource-before, action/page-before AND after-handler, result-before denials
  run with load/render0. Native model-binding errors become400 before load.
- Scoped counters prove load1/Razor0/layout0 for Markdown; ordinary MVC ViewResult
  and PageResult retain existing layout for HTML. Concurrent alice/bob requests do
  not share grants or counts. Demo identity is not credential-provider certification.
- GET/HEAD200/400/401/403/404/406/500 status, content type/length when present, location,
  cookies/challenge/Vary/cache/counters parity; zero HEAD wire bytes. Host302 remains.
- Final Vary restores early Cookie/wildcard after downstream OnStarting overwrites,
  merges trusted X-Example/Accept and deduplicates. Incoming attacker Vary is ignored.
  Three no-store fields, UTF-8, multiple Set-Cookie including Expires comma preserved.
- Host error re-execution retains original registration for404/418/generic500 and
  host cookies; authorize/load/render/native Razor/handler exceptions hide secrets.
  Synthesized/host error responses remove stale length/encoding/ETag metadata.
- Active cancellation console test waits for loader entry, cancels RequestAborted,
  observes cancellation and proves render0. Already-cancelled requests also never load.
- A raw HTTP stream test requires status200/final policy headers/partial body before
  observing abort; it cannot pass from an unrelated precommit failure. No new500 or
  secret body is appended. HTML/stream responses are not collected by the library.

Resource AFTER-result policy cannot revoke prior loading. Arbitrary blocking callbacks
must honor cancellation; no process-level forced cancellation or production provider,
TLS, HTTP2/3, CDN, browser, Blazor or deployed-origin certification is claimed.

## Artifact and audit evidence

Pack uses SDK10.0.402 and inspects exactly8 entries: metadata rels/content types/nuspec/
core-properties/nuget.psmdcp plus README/LICENSE/DLL/XML. Tests explicitly reject injected
build targets/buildTransitive props/tools/unexpected runtimes. Public SCM is omitted
rather than invented. Shared framework reference is explicit, NuGet dependencies absent.

The fresh consumer has only PackageReference exact0.1.0-alpha.0, no ProjectReference,
no project-type dependency or alternate package cache. It restores the inspected nupkg
from a private local feed while normal public NuGet advisory source remains enabled.
The full MVC+Pages wire matrix is reused from a side-effect-free assertion module.
Pre-policy inspected package SHA256: `2b66050474372c997465fefbe77d9209ee24ca7b6bec1842514ab0d69ae9b056`.
Package ZIP metadata can change between packs; each run validates its own actual artifact.

NuGet audit does NOT scan Microsoft.AspNetCore.App/runtime/OS. Official .NET10 release
metadata on2026-10-25 lists latestSDK10.0.402/runtime10.0.13 (security release2026-10-13),
active LTS/EOL2028-11-14. Actual child process reports runtime10.0.13 and the harness
asserts it; globalSDK10.0.401/runtime10.0.12 was not changed. This patch/support check
is separate evidence, not an all-runtime-CVE-free claim. Current older prototype
results are historical only. [Official metadata](https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json).

Tests copy source hosts to unique temporary roots, reserve Kestrel random loopback
ports and own build/runtime process groups. Cleanup precedes directory removal and
only sanitized environment/explicit temporary SDK root is forwarded. Existing port3000
PID19750 is preserved. NuGet publication/signing/ownership/public restore remain deferred.
Next HTML Vary and Nuxt/Cloudflare security failures remain enabled. Astro's former
empty-header400 mismatch is historical; local HTML-default regressions pass.
