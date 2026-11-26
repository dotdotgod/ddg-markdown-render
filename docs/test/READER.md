# Reader verification

Use Node >=22.23.4 <23 and pnpm11.25.0.

```sh
pnpm build:reader
pnpm build:reader:extension
pnpm test:reader
pnpm typecheck:reader
pnpm test:reader:package
pnpm dev:reader
```

## Automated evidence

- Core: streamed byte/UTF8/status/MIME bounds; token/node/depth rejection; inert HTML/unsafe URLs,
  safe relative resources/referrer policies, GFM and local fragments, stale request cleanup.
- Extension: minimal manifest; top-frame action behavior; generic error popup and focus changes;
  actual built IIFE twice creates one host/request; close then reinjection opens again.
- Fresh consumer: bundled ESM imports outside workspace; exact selected runtime graph npm audit clean.
- Typecheck currently checks core public declarations and extension checkJs, not all core JS inference.
- Workspace pnpm audit still reports existing unrelated findings; filtered command did not isolate graph.
  The fresh runtime consumer audit must not be described as whole-workspace certification.

## npm alpha consumer verification (2026-11-26 UTC)

The local release tarball passed the fresh-install smoke test: package-root ESM,
standalone `dist/index.js`, strict NodeNext declarations and zero findings from
`npm audit --omit=dev`. This result is separate from the public registry check.

**Public install passed at 23:32 UTC**, after earlier metadata and tarball
404s. Anonymous npm 10.9.9 on Node 22.23.4 (`env -i`, fresh HOME/cache and
empty npm configs) installed `@dotdotgod/markdown-reader@alpha` as
`0.1.0-alpha.0`. Both `alpha` and `latest` pointed to that prerelease;
reading those tags does not imply stable promotion. The registry tarball
matched the staged artifact byte for byte: 76,727 bytes, SHA-1
`4d9e41445522f3c7ae07a13ee6dbea45a7953068`. The downloaded bytes, registry
metadata and consumer lock agreed on SHA-512 SRI:

```text
sha512-Y1CaYKJ4LefAh8xXjAbgnq9lD9EvUPQAI8lJQKd5nQkn+57bTQZnIw91VFWJCKeV6oajXN6Le7e5l3AfnOPqeA==
```

The public consumer passed package-root ESM, standalone `dist/index.js`
import outside its dependency tree, and strict NodeNext declaration checks
with TypeScript 5.9.3. `npm audit --omit=dev` reported zero vulnerabilities
for this consumer only. Neither a registry result nor a local smoke test closes V1.

## Browser evidence (2026-11-14)

Agent-browser isolated Chromium session, local Node fixture, desktop and 390px viewport:
normal Markdown/table/tasks/code display, close/reopen, login denial and existing HttpOnly session
success, oversize error observed. Mobile viewport emulation is not a mobile device test.
Initial axe scan found duplicate main and non-keyboard-scrollable code; these were fixed.
Follow-up scan had zero violations but manual-review items (code region semantics and occluded
checkbox contrast). Code region received an explicit role and regression. AT remains unverified.
Screenshots are temporary `/tmp/ddg-reader-*.png`, not durable release proof.

## Remaining required scenarios

Actual installed Chrome/Edge extension: toolbar/permissions/cookies/CSP/reinjection/restricted pages.
Actual mobile Safari/Chrome: gesture/rotation/safe-area/zoom, parser+DOM responsiveness.
Human keyboard/AT: name/status, trap/restore focus, code/table scroll, background inertness.
Strict CSP/Trusted Types and host dialog interactions; current stable and candidate minimum versions.
External-image network/referrer observation and slow-request/SPA navigation in browser.

Do not certify these from VM/linkedom units or screenshots. Record version, steps, result and
sanitized evidence, use isolated profiles/accounts, and remove only task-owned servers/profiles.
The active implementation plan remains open until required verification is complete or scope is
explicitly adjusted. No automated E2E suite was added; real scenarios remain required.
