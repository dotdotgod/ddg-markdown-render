# Nuxt verification

Status: private/unpublished. The local patch-line refresh passes HTTP regressions,
but the enabled G5 security gate still fails on minimatch, not deepmerge.
Package remains private/unpublished. No remote, push, registry publish or app deployment.

The current local [contract](../spec/HTTP_CONTRACT.md) defaults missing/empty/SP-HTAB-only
Accept to HTML, including HTML-only routes. Comma-only/malformed 400, q=0/406 and host
policy precedence are unchanged. The October policy run passed all 38 fixtures in
both dev and production; its functional pass did not clear the audit gate.

## Reproduction

Use Node 22.23.4 and pnpm 11.25.0; do not replace the global Node installation.
Local pins: Nuxt/kit/schema 4.6.4, Nitro 2.13.6, H3 1.15.11, Vue 3.5.44,
TypeScript 5.9.3 and vue-tsc 3.3.13.

```bash
pnpm install --frozen-lockfile
pnpm test:nuxt
pnpm typecheck:nuxt
pnpm test:nuxt:dev
pnpm test:nuxt:integration
pnpm test:nuxt:package
pnpm audit --prod
```

## Local patch-line refresh (2026-11-26)

- Frozen install and Nuxt type checks passed; units 57/57, dev and production
  each 47/47 TAP nodes including all 38 fixtures, no skips.
- The workspace lock resolves node-forge 1.4.4. `pnpm audit --prod --json` exited 1
  on one moderate root, [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249),
  via Nitro → archiver → readdir-glob → minimatch 10.2.6.
- The actual tarball consumer passed import/type/module/build/production HTTP,
  but `test:nuxt:package` exited 1 at G5. npm reports nine affected labels (the
  eight host labels plus the adapter), not nine distinct advisories. Fresh host
  probes with Nitro 2.13.6 and 2.14.0 both had the same single advisory; 2.14.0
  was not selected. No override or audit suppression was applied.

Session evidence: `/tmp/ddg-audit-phase2.p3MBYE/gates` (TAP and exit codes)
and `/tmp/ddg-sol-js-501` (workspace and independent npm audit JSON).

## Historical local policy regression (2026-10-28 UTC)

| Check | Result |
| --- | --- |
| Library unit + owned-process regressions | 57/57 pass, exit0 |
| Library/server TypeScript + Vue app types | pass, exit 0 |
| Real Nuxt development server | 8/8 groups,38/38 raw fixtures,47/47 nodes pass |
| Node production build/server | 8/8 groups,38/38 raw fixtures,47/47 nodes pass |
| External tarball import/types/module/build/HTTP | pass functionally; no workspace/link fallback |
| Fresh required-consumer audit assertion | **fails**, exit1: deepmerge GHSA-gcqx-w48m-w2h4,8 low affected labels/one root |
| Workspace lock boundary | node-forge1.4.0 remains unchanged; no dependency remediation applied |

Both server runs report47 nodes including parents, with no skips. Missing/empty/OWS
HTML defaults, comma-only/malformed400 and host-first rejection all pass. Functional
tarball success does not clear the required-consumer audit assertion.

## Coverage

- Same URL HTML/Markdown; fixed/dynamic/public/protected/host-only/HTML-only,
  unregistered/API/asset and non-GET/HEAD pass-through; URL/query inline escaping.
- Host credential/resource denial precedes load and optional hook. Extra deny/throw
  covers HTML, Markdown and prefetch. A committed H3 authorization response returning
  undefined never loads. Accidental unreturned next is awaited; double next runs once.
- Markdown load 1/Vue render 0, denied load/render 0; request-local concurrent alice/bob
  isolation. Demo headers are not real authentication or provider certification.
- Final Vary survives downstream SSR replacement; early host Cookie/wildcard,
  Node+Web merges, declared wildcard, dedup and request-Vary rejection.
- All three no-store headers, UTF-8, challenge, multiple cookies with Expires commas.
  200/400/401/403/404/406/500 GET/HEAD status/header/counter parity and 0-byte HEAD.
- Unexpected hook/loader/renderer and real Vue SSR errors become generic finalized
  500s without secrets/stale framing. Deliberate native H3 401/403/404 from host,
  view gate and framework404 preserve custom error body/challenge/two cookies for
  both Accept values and GET/HEAD. The ordinary host-owned errorHandler chain
  explicitly finalizes before direct send; the module does not replace it.
  Unregistered errors keep host/default behavior. No arbitrary direct-send guarantee.
- Stream identity is preserved, HTML is not read or converted; discarded Web HEAD
  streams are cancelled. Committed response recovery is deliberately unsupported.
- HTML includes Nuxt hydration state/script references; built JS assets pass through.
  No actual browser automation or deployed edge/CDN verification was performed.

## Isolation and package evidence

Tests copy the example into unique temporary apps and reserve random loopback
ports. Owned process groups cover build and runtime, even if a leader exits before
descendants; termination escalates before temporary-directory removal. Unit tests
exercise orphan cleanup and timeout. Only sanitized host environment is forwarded.
User server 127.0.0.1:3000/PID 19750 was preserved.

External smoke installs npm pack's actual tarball into a new temporary directory,
checks the file allowlist and root Apache license, ESM/public declarations/module,
then builds and runs a real Nuxt consumer. Next/React/Astro/Cloudflare tooling are
absent. The package has no general runtime dependencies, but Nuxt/Nitro peers
are **required**, not optional; the smoke audits the required graph.

The audit runs before adding TypeScript/@types/node; example vue-tsc is separate
local type tooling. No optional template engines or Cloudflare tools are installed
in that consumer. Pre-policy inspected local artifact: 19 files, SHA-1
c0fb1f943d5dfd70adc811800e3d34a096ad9755. This is a local pack hash, not a
published registry digest. Public registry installation/hash/tags are not claimed.

## Historical audit snapshots (2026-10-25 and 2026-10-28 UTC)

The 2026-10-25 workspace lock contained Nuxt → Nitro → listhen → node-forge 1.4.0.
High GHSA-86w9-cpqp-85rv accounted for eight affected package labels in that snapshot.

In the 2026-10-28 fresh tarball consumer, listhen's compatible range resolves
node-forge 1.4.1; that did not change the workspace lock. The fresh audit instead
reported low GHSA-gcqx-w48m-w2h4 via Nitro’s Rollup tooling (eight affected labels,
one root advisory). Functional ESM/types/module/build/HTTP passed; the enabled audit
assertion exited 1. The advisory was withdrawn on 2026-11-16, not fixed by a local
deepmerge upgrade or suppression. Cloudflare tooling is a separate graph.

## Existing adapter baseline (2026-10-25 UTC)

Parent reruns retained Next 47 and Astro 42 passing units and both external package
smokes (Astro core audit zero). Next dev/production failed only HTML Vary;
Astro failed only empty Accept under the former 400 policy. This is historical,
not the current38-case regression result. A first Astro dev startup timeout
while the initial Nuxt build was CPU-heavy disappeared on sequential retry; it is
not reported as a persistent regression. See their maintained test documents.
