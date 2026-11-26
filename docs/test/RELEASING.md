# npm alpha publication

## 0.1.0-alpha.1 — 2026-11-26 UTC

The public registry resolves `@dotdotgod/markdown-render-next@alpha` to `0.1.0-alpha.1`. `latest` stayed at `0.1.0-alpha.0`; it was not promoted. After npm accepted the inspected tarball with public access and tag `alpha`, anonymous metadata and a fresh registry download matched the submitted bytes.

- Next 16.4.6 / React 19.3.1; absent, empty and SP/HTAB-only Accept selects HTML.
- 15 files, 10,275 bytes. SHA-1: `34b436b25475832b7fcf15dfc6cfe2f830869e7b`.
- Integrity: `sha512-0UFJv/IgG/KyFJLV/sxBUM4hdl26oG/6p+OWxrOq7sgVze7cfG//j5+V9Ys8iyY2tnbZDMSW4XQ+zHbaOx0/Mw==`.
- Local: 52/52 units; build, types and consumer smoke passed. Dev and production each passed 7/8 HTTP scenarios; HTML still loses required Vary tokens. This alpha requires no-store at every cache layer.
- Anonymous public `@alpha` install: lockfile version and integrity matched, ESM imports from both exports and TypeScript checks passed, and `npm audit --omit=dev` found zero vulnerabilities.
- The workspace production audit is **not** clean: the private Nuxt graph retains its moderate minimatch advisory.

## Historical 0.1.0-alpha.0 release record

The user approved public npm publication of @dotdotgod/markdown-render-next.
Release candidate: 0.1.0-alpha.0, dist-tag alpha, access public, Apache-2.0.
Stable/latest publication and deployments require separate approval.

Status check recorded on 2026-10-25: public package metadata returned HTTP200;
alpha and latest both pointed to0.1.0-alpha.0. The initial processing/404 result is
historical. Public Next consumer installation and published-artifact hash comparison
remain unverified. No stable/latest promotion, republishing or tag administration is
authorized by the current local-only adapter program.

Current local [negotiation policy](../spec/HTTP_CONTRACT.md) now treats missing,
empty and SP/HTAB-only Accept as HTML. The published 0.1.0-alpha.0 parser retains
its earlier explicitly-empty rejection; no version bump or republish occurred.
Local policy-change regression is separate from this historical release evidence.

Submitted artifact: 15 files, 28.5 kB unpacked, 10.0 kB tarball.
SHA-1: 3c5659e0d454547dcdbdcda53582025c64d5b429.

The full HTML Vary contract test still fails. The alpha explicitly documents
no-store operation, unsupported integrations and that it is not a stable or fully
compliant release. Keep this failing gate visible; alpha authorization is not a
claim that the HTTP contract is satisfied.

## Verification

From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm test:package
pnpm test:integration
pnpm test:dev
pnpm audit --prod
```

Recorded: 47 unit tests, example type checks, isolated production build and the
external tarball-consumer smoke test pass. Dev and production each pass seven
of eight scenario groups and fail only the known HTML Vary gate. The historical
Next-only audit was finding-free. The later workspace snapshot had locked Nuxt
node-forge plus optional Cloudflare undici: two high/two moderate roots. The October
policy regression separately recorded fresh Nuxt deepmerge and locked Laravel
symfony/mime findings in [local verification](LOCAL_ADAPTERS.md). For the local
Next.js 16.4.6 refresh, see [Next.js verification](NEXTJS.md); the published alpha
peer still pins 16.4.2.

The tarball contains only package.json, README.md, LICENSE and compiled dist JS
and declarations. It includes no local plans, app data, credentials or node_modules.
The package README is standalone; repository-local documentation is not bundled.
The root and example manifests remain private. No public repository URL or npm
provenance claim is invented. Git was initialized locally on main; no staging,
commits, remotes or push were performed.

## Registry steps

Historical publication procedure, not an instruction to republish during the current
local-only program. A later authorized release uses the package directory, not root:

```bash
cd packages/next
npm whoami --registry=https://registry.npmjs.org
npm publish --dry-run --access public --tag alpha --registry=https://registry.npmjs.org
npm publish --access public --tag alpha --registry=https://registry.npmjs.org
npm view @dotdotgod/markdown-render-next@0.1.0-alpha.0 version dist.integrity --json --registry=https://registry.npmjs.org
npm view @dotdotgod/markdown-render-next dist-tags --json --registry=https://registry.npmjs.org
```

prepack compiles the library. publishConfig defaults to the public npm registry,
public access and alpha tag. Never add latest as part of this alpha operation.
Do not bypass npm 2FA or alter account policy; if authentication blocks publication,
ask the user to finish npm authentication or publish interactively.

npm whoami returned dotdotgod. Organization-list endpoints returned 403, which
does not establish whether the same-name personal scope can publish. Registry
npm accepted publication under this personal scope. The later recorded public
metadata200 confirms visibility, not fresh consumer installation or tag cleanup.

Public-consumer follow-up, not executed as part of this local implementation:

```bash
npm install @dotdotgod/markdown-render-next@alpha
```
