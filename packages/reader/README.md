# Markdown Reader (experimental alpha)

Framework-independent, temporary reader for the **current** HTTP(S) page.
`@dotdotgod/markdown-reader@0.1.0-alpha.0` is an experimental npm alpha, not a
stable release or a browser compatibility or accessibility certification.
Project-authored code is Apache-2.0; see `THIRD_PARTY_NOTICES.md` for dependency licenses.

```sh
npm install @dotdotgod/markdown-reader@alpha
```

```js
import { openMarkdownReader } from '@dotdotgod/markdown-reader';
document.querySelector('[data-read-markdown]').addEventListener('click', openMarkdownReader);
```

The sole public function accepts no URL. It snapshots the current URL, preserving
query parameters and removing the fragment. Repeated calls focus the existing
dialog in that document. Bundle the package-root ESM import with your app;
TypeScript declarations are included. The tarball also ships a standalone
browser bundle at `dist/index.js` (a file, not a package export). No CDN or
remote executable code is required.

## Request and lifecycle

- Explicit user action only: same-origin GET, `Accept: text/markdown`, existing
  same-origin credentials, no-store, redirect:error. No background proxy or storage.
- Only status 200, `text/markdown` and valid UTF-8 succeed. HTML and partial
  responses do not silently fall back. Login, permission, unavailable document,
  unsupported response, server, encoding, capacity and transport errors are shown
  without displaying server error bodies. Close and explicit retry remain available.
- Headers/body network deadline: 15 seconds. At most 65,536 decoded stream bytes,
  20,000 recursive parser tokens and 20,000 content DOM nodes. Oversized documents
  fail rather than truncate. Token/node budgets are checked before content DOM
  creation; token budget is **post-parse**, not a parser allocation guarantee.
- `maxNesting:20` limits markdown-it nesting interpretation. Because the parser
  can omit deeper content, documents whose opening tokens reach level 19 are
  conservatively rejected, including some valid boundary-depth documents.
  The synchronous parser has **no hard CPU deadline**.
  Desktop bounded-input benchmarks informed this policy, not a mobile runtime claim.
- Navigation.currententrychange when available, popstate, visibilitychange and a
  250ms fallback interval only while open detect path/query changes and close.
  Fragment-only changes are ignored. Request generation and URL are checked again
  immediately before response use and DOM publication; no history monkey patch.
- Close/retry/pagehide abort requests; close removes listeners/timers and document
  content. Navigation leaves only a fixed reopen notice until next open/pagehide.

## Rendering and privacy

markdown-it 15.0.3 + @mdit/plugin-tasklist 1.3.0 (`label:false`) supply CommonMark,
GFM tables, strike and disabled task checkboxes, not a full GFM conformance claim.
Raw HTML, linkification and typographer are disabled. An allowlisted token renderer
uses DOM creation/textContent only; no HTML sinks, DOMPurify or arbitrary attrs.
Checkboxes are fixed disabled inputs; only checked metadata is read.

Links/images accept HTTP(S) only. Relative targets resolve against the captured
document URL, never the host base element. Recognized local heading fragments
scroll within the reader without history changes. Links/images use no-referrer;
links additionally use noopener/noreferrer. Failed images become alt text.
**External images load by default** (lazy): their servers may learn IP, URL
identifiers and browser-managed cookie information. Referrer suppression cannot
remove identifiers already in an image URL. No image proxy or download-size cap.
There are no separate line/image count caps, telemetry or persistent body storage.

## Browser and host limits

Native dialog in Shadow DOM provides modal behavior and internal fixed CSS.
Chrome/Edge 127+ extension support and Safari 15.4+ site support are tentative
compatibility targets, not verified minimum-runtime claims.

**V1 manual verification is incomplete.** A limited desktop Chromium fixture
check is not real-browser compatibility coverage. Installed Chrome/Edge
extension behavior (including session cookies and restricted pages), strict
CSP/Trusted Types and host-dialog interactions across supported browsers, and
real-device mobile Safari/Chrome behavior (including gestures, zoom, rotation
and responsiveness) remain unverified. Manual keyboard and assistive technology
(AT), including screen reader announcements and focus trapping/restoration,
also remain unverified. Automated checks and mobile viewport emulation do not
close these gates.

CSP may block inline stylesheet, images or network access. No nonce, policy bypass
or CSP relaxation is attempted; weak styling support can make the dialog unusable.
Shadow DOM/extension isolation does **not** make the host confidential or trustworthy:
the host can observe or modify shared DOM. Existing host dialogs/styles may conflict.

## Local checks

With parent-installed dependencies and the selected Node 22 SDK:

```sh
pnpm --filter @dotdotgod/markdown-reader test
pnpm --filter @dotdotgod/markdown-reader typecheck
pnpm --filter @dotdotgod/markdown-reader build
```

Units use node:test + linkedom 0.18.15 for request policy, safe output and stale
response lifecycle. They do not certify browser security, native dialog or AT.
The declaration check validates the public TypeScript entrypoint, not checkJs.
