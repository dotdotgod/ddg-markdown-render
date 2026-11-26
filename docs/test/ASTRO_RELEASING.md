# Astro npm alpha publication

## 0.1.0-alpha.1 — 2026-11-26 UTC

The public registry resolves `@dotdotgod/markdown-render-astro@alpha` to `0.1.0-alpha.1`. `latest` stayed at `0.1.0-alpha.0`; there was no promotion. The earlier attempt to remove `latest` returned E403 (see below). Public metadata and an anonymous download matched the exact inspected tarball submitted to npm.

- Astro 7.4.13 peer; absent, empty and SP/HTAB-only Accept selects HTML.
- 15 files, 10,999 bytes. SHA-1: `845d078ea7b8e895cb26cc7ff827817d0dc4d5b7`.
- Integrity: `sha512-ucP3pKVXNQBmS+QC/z/mOv9mxunK9NoP+EKirMFDGU4jaaGgqDnTijtfqgTG7Mw6oLRAhk1kQCpktjVpJEjwkg==`.
- Local: 47/47 units; dev and preview each passed all 38 HTTP fixtures without skips. Preview initially selected a different ephemeral port; the unchanged suite passed on rerun. No deployment or edge/CDN certification.

- The public `ASTRO_PACKAGE_SOURCE=@dotdotgod/markdown-render-astro@alpha` smoke passed in a clean anonymous environment: ESM, types and Cloudflare build. Library + Astro audited zero vulnerabilities before optional tooling was added; the optional host tooling graph independently audited zero.

## Historical 0.1.0-alpha.0 release record

The user approved @dotdotgod/markdown-render-astro@0.1.0-alpha.0 publication
with public access and the alpha tag. After distinguishing library dependencies
from optional Cloudflare tooling, the user instructed publication to continue.
Stable/latest promotion, actual Cloudflare deployment, Next republishing and
dependency overrides are excluded.

Status: 0.1.0-alpha.0 is publicly available and @alpha installation is verified,
including an anonymous fresh-HOME/fresh-cache consumer run. Published tarball
SHA-1/integrity match the submitted artifact. Initial 404/ETARGET cleared for npm
installation after processing; do not republish the same version.

**Unresolved tag cleanup:** publication explicitly used --tag alpha, but registry
metadata shows both alpha and latest pointing to 0.1.0-alpha.0. Removing latest
with npm dist-tag rm returned E403. No auth/security policy was changed. The
release is still experimental and must not be described as stable/latest-ready.
npm whoami returned dotdotgod. Root and examples remain private.

**Published/local boundary:** this document records the immutable 0.1.0-alpha.0 release
and its former empty-Accept 400 contract. Current local source now defaults absent,
empty and SP/HTAB-only Accept to HTML under the [updated contract](../spec/HTTP_CONTRACT.md).
Current local dev/preview each pass38/38 fixtures; no release/version bump or published bytes changed.

## Local tooling refresh (2026-11-26)

The working tree pins Astro 7.4.13; the private example uses upstream
@astrojs/cloudflare 14.4.9 and Wrangler 4.168.0. Their Miniflare branches resolve
undici 7.30.1 and 7.30.2. The Q11 override was unnecessary and was not applied.
The published alpha still pins Astro 7.4.2; no bytes, version or tags changed.

- Frozen install passed. Astro units 47/47, dev and preview each 47/47 TAP nodes
  (38/38 fixtures), local tarball smoke and types passed. Astro check: 17 files,
  0 errors/warnings/hints; astro2tsx 0.1.5 is a dev-only checker dependency.
- Independent local-tarball npm audits found zero advisories in the library +
  Astro graph and zero after adding optional Cloudflare tools. These are not
  rechecks of the published artifact or clearance of the full workspace: the
  remaining workspace advisory is on the [Nuxt graph](NUXT.md).

Session evidence: `/tmp/ddg-audit-phase2.p3MBYE/gates` (Astro tests/types) and
`/tmp/ddg-sol-js-501` (packed consumer and workspace audit JSON). No actual
Cloudflare deployment or edge/CDN validation took place.

## Validation boundaries

The published alpha declares no dependencies of its own and pins Astro 7.4.2 as
its sole peer. It does not bundle a template engine, @astrojs/cloudflare, Wrangler
or Miniflare. Local peers are tracked separately from immutable release metadata.

The external-consumer smoke test first installs the library tarball, Astro and
TypeScript without Cloudflare tools. It creates a consumer lockfile, runs npm
audit --omit=dev, asserts zero advisories and asserts the tools are absent, then
checks ESM and declarations. Only afterwards does it install optional Cloudflare
tools and build the host. This separates library safety from example/tooling
risk rather than claiming the whole workspace audit passes.

Historical release verification on Node.js 22.23.4/pnpm 11.25.0, before the local policy change:

| Check | Result |
| --- | --- |
| Astro unit/types | 42 tests and tsc/Astro check pass |
| External package | Local tarball and published @alpha: library+Astro audit 0; ESM/types/Cloudflare build pass |
| Astro dev/preview | Only empty Accept fails; 33/34 fixtures and 7/8 scenario groups pass |
| Normal Accept values | text/html and text/markdown both return 200 with correct headers |
| Next regression | 47 unit, types and package pass; only existing HTML Vary fails in dev/production |
| Release-time optional Cloudflare tooling audit | high1/moderate2; later workspace/consumer inventory is recorded separately |
| Published artifact | npm pack download SHA-1/SHA-512 match submitted tarball |
| Dist-tags | alpha correct; unintended latest remains, removal blocked by E403 |

At release time both HTTP gates remained enabled, with no skipped expectation.
The current local empty-header expectation changed only by explicit user approval;
the published alpha retains the prior parser and recorded mismatch. Next Vary, audit
and production/CDN limitations remain separate; no whole-workspace clearance is claimed.

## Commands

```bash
pnpm install --frozen-lockfile
pnpm peers check
pnpm test:astro
pnpm typecheck:astro
pnpm test:astro:package
pnpm test:astro:dev
pnpm test:astro:integration
pnpm test
pnpm typecheck
pnpm test:package
pnpm test:dev
pnpm test:integration
pnpm audit --prod --json
```

## Historical optional-tooling findings (October 2026)

The path is example -> Cloudflare adapter/Vite plugin/Wrangler -> Miniflare ->
undici 7.29.1 in the release-time example lock. The shipped library does not bundle
this chain. The old toolchain generated these findings:

| Advisory | Severity | Title |
| --- | --- | --- |
| [GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c) | High | Unhandled-error DoS on excessive content-encodings |
| [GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685) | Moderate | Unbounded EventSource-parser memory DoS |
| [GHSA-f72v-6w45-q472](https://github.com/advisories/GHSA-f72v-6w45-q472) | Moderate | Subresource Integrity bypass with non-lowercase algorithm tokens |

The fixes are in undici >=7.30.1. Installed Miniflare 5.20261012.0-beta pins
7.29.1. Last checked beta 5.20261019.2-beta also pins 7.29.1.
The local refresh uses upstream Cloudflare releases instead of the proposed Q11
override. Q11 was not authorized or applied. Audit a consumer’s chosen tools
separately; library-only audit evidence does not clear a Cloudflare deployment.

## Artifact and publication

Allowlisted files: package.json, README, Apache LICENSE and dist JS/declarations.
No example, source plans, credentials or node_modules are included. No repository
URL or provenance claim is invented. The inspected and submitted tarball has
15 files, 10,927 bytes packed and 30,602 bytes unpacked.

- SHA-1: d5693d18bfd6236d324ef78dbd00d12285a8a3b1.
- Integrity: sha512-ZvJ5ETfzmUO0rKPa+jNCFC/0MqmkaonHlFGC3XL0AEYoOUyiYL9CZcS3/e/zWzXMrhdzrhNtqIRaWdKHWjziwQ==.

The exact packed tarball passed publish --dry-run, then npm publish with explicit
--access public --tag alpha --registry=https://registry.npmjs.org. npm printed
`+ @dotdotgod/markdown-render-astro@0.1.0-alpha.0` and a processing notice.
This proves submission acceptance, not public metadata/tag/install availability.

The inspected tarball was published with explicit alpha, not an intentional latest
promotion. Registry version, alpha tag, integrity and downloaded archive match.
The following published-source checks passed, including a new temporary HOME
without prior npm credentials/cache:

```bash
ASTRO_PACKAGE_SOURCE=@dotdotgod/markdown-render-astro@alpha pnpm test:astro:package
```

The first immediate registry attempt failed with ETARGET, then subsequent @alpha
runs passed imports/runtime/types/build and audit. Anonymous metadata returned
200. A separate raw unauthenticated tarball URL probe still returned 404 while
npm pack and fresh anonymous npm install succeeded; no universal HTTP endpoint
consistency claim is made.

## Follow-up: npm retained latest

A subsequent `npm dist-tag rm @dotdotgod/markdown-render-astro latest` also
returned E403: npm forbids deleting the sole `latest` tag. The tag was not
removed. Do not promote an alpha to `latest` or change account/security policy
to work around this restriction. Verify the tags read-only after any new release.
The active release plan remains open only for this administrative verification.
