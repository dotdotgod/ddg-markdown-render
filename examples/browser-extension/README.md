# Local Markdown Reader extension

Private, unpacked MV3 example for Chrome and Edge **127 or newer**. This minimum
uses the official `chrome.action.openPopup()` API; it is not a claim that these
browser versions have been tested with an installed extension.

## Build and install

Use the repository's Node.js 22.23.4 baseline and parent-managed workspace install.
Build the shared reader first, then from the repository root:

```sh
pnpm --filter @dotdotgod/markdown-reader build
pnpm --filter @ddg-markdown-render/example-browser-extension build
pnpm --filter @ddg-markdown-render/example-browser-extension typecheck
pnpm --filter @ddg-markdown-render/example-browser-extension test
```

Open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose
**Load unpacked**, and select this package's `dist/` directory. Pin the action,
open an HTTP/HTTPS page, and click **Read Markdown**. Rebuild and reload the
extension after source changes. Store registration and publication are excluded.

## Behavior and boundaries

- The action has no default popup. `activeTab` and `scripting` are the only
  permissions; there are no persistent host permissions, storage, cookies API,
  automatic page scripts, runtime messages, or background fetch proxy.
- Each click injects bundled `content.js` into frame 0 of the clicked tab using
  the isolated world. It calls the public `openMarkdownReader()` core API. The
  isolated-world entry retains the first core function across IIFE reinjections,
  preserving its module state. The common reader owns fetch, modal state, and
  same-document instance reuse; no singleton is written into the page MAIN world.
- Internal pages, file URLs, and denied injections show a generic extension-owned
  error popup. Popup setup/open/clear is serialized and tab-scoped; clearing in
  `finally` lets later action clicks retry rather than leaving a default popup.
  Permission-free active-tab queries before setup and immediately before opening
  suppress stale errors after a tab/window switch. Chrome offers no atomic
  tab-targeted popup API, so a switch after the final query remains an API race
  for V1 verification; the generic popup contains no document data.
  Popup API failures are consumed without logging page URLs, bodies, or errors.
  If the tab/window disappears or the browser denies the popup, no error surface
  can be guaranteed.
- No URL/body is sent to the worker or persisted by extension code. The worker
  receives the action's browser-provided tab metadata but does not log it.
- Fetch uses the shared reader's same-origin site session, not the cookies API.
  Browser/site policy can still deny it. No authentication or CSP bypass is
  provided. Shadow DOM/isolated execution do not protect rendered document
  contents from the host page.
- Shared reader external images connect to their image servers by default.
  No-referrer suppresses the referring document URL, not the image URL's own
  identifiers, client IP, or browser cookie policy. See the shared reader docs.
- All executable code is bundled locally; there is no remote script loader.

## Verification status

`node:test` fakes check clicked-tab/top-frame selection, HTTP(S) scheme handling,
repeat dispatch, injection rejection, popup cleanup/retry, overlap handling, and
stale-error suppression after tab/window switches.
Artifact tests inspect permissions, local-only file layout, bundled IIFE content,
worker listener dispatch and static error markup. Type checking covers extension
source with a minimal declaration of the Chrome API surface it uses.

These checks do **not** establish real installed Chrome/Edge behavior, session
cookies, CSP/Trusted Types compatibility, or accessibility. Those remain V1
manual verification requirements in the [plan](../../docs/plan/markdown-reader/TASKS.md).
