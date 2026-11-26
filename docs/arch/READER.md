# Markdown Reader

Status: experimental npm alpha; the example apps are private. Browser compatibility certification is incomplete.

## Boundaries

`packages/reader` exposes `openMarkdownReader()` for the current HTTP(S) document only.
`examples/browser-extension` bundles it into an MV3 isolated-world content script;
`examples/reader` demonstrates site installation and the existing negotiation engine.

The extension grants only activeTab+scripting. No host-wide permissions, cookie reads,
background fetch proxy, storage, remote code or telemetry are added. A retained isolated-world
entry function makes repeated IIFE injection reuse the first module's document state.

## Request and lifetime

GET current URL without fragment, preserving query; Accept text/markdown, same-origin
credentials, no-store, redirect:error. Only HTTP200 with Markdown MIME and valid UTF-8
is accepted. Server authorization remains authoritative. HTML is never extracted or inserted.

Native dialog in Shadow DOM is a right overlay on desktop and full-screen at <=48rem.
Close/abort/pagehide discard state; URL/generation are checked immediately before publishing.
Navigation events plus an open-only 250ms check invalidate path/query changes, not fragments.
Shadow DOM isolates styles, not confidential content from the host page.

## Rendering and limits

markdown-it15.0.3 + tasklist1.3.0 produce tokens, mapped to fixed DOM/textContent without HTML sinks.
URL output allows HTTP(S), relative to captured document URL, not host baseURI. Local fragment
links use a reader-local heading map. External images load by default with no-referrer;
image URLs, IP and browser-permitted cookies still reach their providers. No image proxy.

Decoded response <=65536 bytes; recursive tokens and estimated content nodes <=20000 each.
Parser maxNesting20 is conservatively rejected at the emitted ceiling to prevent silent omission.
Network deadline15s is not a synchronous CPU deadline. Mobile responsiveness remains unverified.

## Installation and known limits

Use the workspace package in a locally bundled site, or load
`examples/browser-extension/dist` unpacked after `pnpm build:reader:extension`.
See the example/package READMEs. Third-party notices and Apache license accompany extension output.

Chrome127+ is the declared API floor; Edge127 and site Safari15.4/Chrome102 are candidate floors,
not measured compatibility promises. Strict CSP, Trusted Types, host dialogs, actual mobile,
AT and installed extension flows require further verification. Popup focus can change between
last active-tab check and openPopup, whose API cannot atomically target a tab.

No publication/deployment/commit is performed. Existing Next Vary and dependency-audit gates remain.
