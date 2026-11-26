# Astro + Cloudflare verification

Status: experimental local validation; not full-contract or production certification.
The example remains private. Historical published @alpha install/ESM/types/build and
library+Astro consumer audit passed, including an anonymous fresh-HOME run.
Unintended latest-tag cleanup is blocked by npm E403. See [release status and
local tooling verification](ASTRO_RELEASING.md).

Current local source follows the approved [HTML-default policy](../spec/HTTP_CONTRACT.md):
missing/empty/SP-HTAB-only Accept selects HTML, including HTML-only routes; comma-only
lists and other malformed input still require 400. Host denial stays first. The shared
suite has 38 cases and local unit/wire/artifact regressions pass. Published
0.1.0-alpha.0 bytes remain unchanged; historical release evidence is separate.

## Commands

Use Node.js >=22.23.4 <23 (recorded 22.23.4), pnpm 11.25.0:

```bash
pnpm install --frozen-lockfile
pnpm test:astro
pnpm typecheck:astro
pnpm test:astro:package
pnpm test:astro:dev
pnpm test:astro:integration
```

The last two retain raw empty-header and OWS cases with HTML expectations, plus
comma-only/malformed 400 cases. Each common case remains an enabled subtest;
both modes pass all38 cases without skipping the former failing empty-header leaf.

## Historical local policy regression (2026-10-28 UTC)

Baseline: Astro 7.4.2, @astrojs/cloudflare 14.4.2, Wrangler 4.151.0,
compatibility date 2026-10-19, TypeScript 5.9.3.

| Check | Result |
| --- | --- |
| Unit | 47/47 pass; all38 shared fixtures plus blank-input boundary regression |
| Types | Library tsc and Astro check pass, zero errors/warnings/hints |
| Package boundary | Current local tarball imports/types/Cloudflare build pass without Next/React; consumer audit0. Published-alpha evidence is historical |
| Dev HTTP | 8/8 scenario groups; 38/38 fixtures, 47/47 test nodes pass |
| Build/preview HTTP | Isolated production build and8/8 groups, 38/38 fixtures, 47/47 nodes pass |
| Next local regression | 52 units/types/package pass; only existing HTML Vary gate fails in dev/production |

The 2026-10-25 pre-policy TAP had43 nodes,40 pass/3 fail from one empty-header leaf
and its parents. That historical400-vs200 mismatch is superseded only in local source;
the new47-node results do not retroactively change the published alpha.

At the same public `/` URL, both dev and preview return:

| Request Accept | Status | Content-Type |
| --- | --- | --- |
| text/html | 200 | text/html; charset=utf-8 |
| text/markdown | 200 | text/markdown; charset=utf-8 |

Both preserve Vary: Accept plus X-Example and all no-store policies. Alternating
representations run one selected loader; Markdown runs zero HTML page renders.
Normal Accept forwarding needs no extra setting in this tested configuration.

## Coverage

- Common Accept quality/specificity, malformed headers, defaults, HTML-only 406.
- Static URL and dynamic params/query, inline escaping, 400/401/403/404/406/500.
- Final headers on HTML/Markdown, wildcard/deduplication, trusted declarations,
  ignored request Vary, permissive host CDN headers overridden by no-store.
- Stream pass-through without text buffering and GET/HEAD status/header parity.
- Host-only and extra-view denials before loading, preserved Origin Vary, challenge,
  multiple cookies including Expires, and Astro cookies appended by the adapter.
- HEAD control-flow counters compared with GET, zero protected loads on denials.
- Authorization/load exceptions redact secrets and stop protected processing.
- Alternating/concurrent users stay request-local; forged internal context ignored.
- Unregistered pages, API, static assets and non-read methods keep host behavior.
- No internal Markdown endpoint exists; its guessed URL is 404.

The demo x-example-user header is client-controlled. These checks prove flow,
not credential verification or production session/OAuth providers. Follow the
[authentication acceptance checklist](NEXTJS.md#host-authentication-acceptance-checklist)
when adding a real provider; adapt Next-specific direct/RSC cases to Astro.

## Isolation and package boundary

HTTP tests copy the example into unique temporary sibling apps, excluding
node_modules, dist/.astro/.wrangler and env/secret files. They link existing
dependencies, use ephemeral loopback ports and terminate only owned children.
Child environments are allowlisted to avoid credentials, debug dumps and agent
auto-backgrounding. Build/readiness/requests observe cancellation. No remote
bindings, account resources, npm publication or deployment are used.

The package test packs only package.json, README, LICENSE and dist JS/declarations,
installs in a temporary consumer outside the workspace, checks ESM and declarations,
and first audits the library+Astro peer consumer with zero known advisories,
asserting Cloudflare tooling is absent. It then adds optional Cloudflare tools and
builds the copied host; those tools still have workspace advisories. Registry access is needed. Installation scripts are initially disabled, then only esbuild/workerd
are rebuilt. Consumer files and children are cleaned up. The user's Next server
and example build artifacts are preserved.

## Historical runtime distinction

Raw Node HTTP distinguished absent from empty Accept, but local Astro dev/preview
and direct workerd lost the empty field. Under the former 400 requirement that was
a gate failure. Both inputs now select HTML locally, so that distinction no longer
changes selection. The HTTP fixture remains enabled; actual Cloudflare edge/CDN
behavior is still unverified. See [architecture](../arch/ASTRO.md).

SSG/Pages, other framework versions/runtimes, arbitrary host rewrites, browser
transitions, generators, real credentials, MCP and actual CDN deployment/cache
behavior remain unverified. Q10's historical experimental exception is not a
production-compliance claim or a change to the already published alpha.
