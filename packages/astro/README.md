# @dotdotgod/markdown-render-astro

Experimental same-URL HTML/Markdown negotiation for Astro. Apache-2.0, ESM and
TypeScript declarations. **Experimental alpha; not production-certified.**
The library declares only Astro as a peer; it does not require a template engine,
Cloudflare adapter, Wrangler or Miniflare. Audit your chosen host tools separately;
those tools and undici are not bundled in this library.

## Status and requirements

The published 0.1.0-alpha.0 pins Astro 7.4.2. The local package pins Astro 7.4.13;
the private example uses upstream @astrojs/cloudflare 14.4.9 and Wrangler 4.168.0
without dependency overrides. The local toolchain uses Node.js 22.23.4, pnpm 11.25.0
and TypeScript 5.9.3. Pure SSG and Cloudflare Pages are not supported.

**Local-source policy change:** absent, empty or SP/HTAB-only Accept now selects HTML,
including HTML-only routes. Comma-only lists and nonempty malformed values remain 400;
host authorization stays first. The enabled HTTP fixture uses that approved expectation;
local dev/preview each pass38/38 cases. The local runtime's loss of an empty field no
longer changes representation selection. Actual Cloudflare edge/CDN behavior is unverified.

**Published alpha is unchanged:** 0.1.0-alpha.0's parser still rejects an explicit empty
value, while the tested local Cloudflare runtime lost it and returned HTML. The historical
mismatch remains part of that release's record; no publication or version bump occurred.

All negotiated responses use `Cache-Control: private, no-store`,
`CDN-Cache-Control: no-store` and `Cloudflare-CDN-Cache-Control: no-store`.
Deployment/cache rules must honor them. Vary alone does not certify CDN cache
isolation. No dependency patches or external proxy are used. The HTML default is an
explicit user-approved local contract change, not a claim that the published alpha changed.

## Minimal wiring

Install the existing experimental alpha in an Astro server-rendered application
(the new local empty-Accept policy is not in that published artifact):

```bash
npm install @dotdotgod/markdown-render-astro@alpha
```

Share a loader between the HTML page and an explicit Markdown handler.

`src/lib/content.ts`:

```ts
export function loadHome() {
  return { title: 'Hello', description: 'One URL, two representations.' };
}
```

`src/pages/index.astro`:

```astro
---
import { loadHome } from '../lib/content';
const data = loadHome();
---
<html lang="en"><head><title>{data.title}</title></head>
<body><h1>{data.title}</h1><p>{data.description}</p></body></html>
```

`src/middleware.ts`:

```ts
import { createMarkdownHandler, createMarkdownMiddleware, escapeMarkdownText }
  from '@dotdotgod/markdown-render-astro';
import { loadHome } from './lib/content';

const home = createMarkdownHandler({
  load: loadHome,
  render: data => '# ' + escapeMarkdownText(data.title) + '\n\n'
    + escapeMarkdownText(data.description) + '\n',
});
export const onRequest = createMarkdownMiddleware({
  resolve: ({ url }) => url.pathname === '/' ? home : undefined,
});
```

Cloudflare host `astro.config.mjs`:

```js
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  output: 'server',
  session: false,
  adapter: cloudflare({ imageService: 'passthrough', remoteBindings: false, persistState: false, inspectorPort: false }),
});
```

Use `session: false` only if the host does not use Astro sessions. Preserve an
existing host's session/image/binding settings rather than replacing them blindly.
Keep negotiated pages on-demand; do not set `prerender = true`. Then request:

```bash
curl -i -H 'Accept: text/html' http://localhost:4321/
curl -i -H 'Accept: text/markdown' http://localhost:4321/
```

## Host policy and API

- `createMarkdownMiddleware({ resolve, host?, vary? })` returns Astro middleware.
  `resolve(context)` returns a handler for both views, `null` for HTML-only or
  `undefined` for unregistered routes. Keep it synchronous, pure registration: no
  protected loading and no reliance on locals assigned later by host policy.
- Pass the existing host middleware, or its official `sequence(...)`, as `host`.
  It must return a Response or `next()`. The library wraps it, so short-circuit
  denials receive final header/HEAD handling. Do not run the only protection in a
  later HTML page: Markdown does not execute that page. Arbitrary host rewrites
  are not supported; the supplied continuation does not accept rewrite targets.
- `createMarkdownHandler({ load, render, authorize?, vary? })` receives synchronous
  Astro params, request, URL, trusted locals and cookies. Optional authorize runs
  before Markdown loading; a Response stops processing, while every other value,
  including undefined, becomes access. Load returns safe data or a Response, and
  render returns a string or async string. One selected Markdown response loads once.
- The host verifies credentials and resource/tenant permissions. Reuse request-local
  grants, never client identity/context headers or global per-user state. Additional
  view authorization cannot override a host denial. Protect HTML loaders too.
- Trusted `vary` field names are validated and copied at construction. The returned
  handler's `vary` metadata is for wrapper composition, not request-driven policy.
  Existing tokens are deduplicated case-insensitively and `*` is retained.
- In current local source, `negotiate(accept, hasMarkdown?)` returns html, markdown,
  400 or 406. Missing/empty/SP-HTAB-only Accept and equal quality prefer HTML.
  Repeated fields combine; empty list members beside valid ranges are ignored, but
  comma-only/malformed input returns 400. Registered HTML-only views can return 406.
  Unregistered routes and non-GET/HEAD keep host behavior.
- `varyAccept(headers, additional?)` merges trusted response dependencies.
- `escapeMarkdownText(text)` handles dynamic inline text only, not URLs, code,
  tables or untrusted templates. Never compile untrusted template source.

Finalization preserves response status, stream, security headers and multiple
cookies without buffering HTML. Bare text/html and text/plain receive UTF-8.
HEAD matches GET headers/status and sends no bytes. For 404/500 it uses an empty
stream rather than null to avoid Astro's subsequent empty-error rerouting.
Pre-response exceptions become a generic 500; failures after HTML streaming has
started cannot be converted to a replacement response.

## Verification boundaries

The common Accept fixtures, one-load/auth ordering, multiple cookies, per-request
isolation, final headers and GET/HEAD checks are exercised in unit and local
workerd tests. The tarball works outside the workspace with ESM, declarations and
a Cloudflare Astro build, without Next/React dependencies.

The negotiation/escaping sources are initially copied from the Next package;
shared fixtures and equivalent expectations guard drift. Keep both copies in
sync until a separately approved shared-source refactor replaces them.

Automatic discovery, generators, base/locales, catch-all routing, prerendered
negotiation, browser transition automation, real authentication providers, MCP,
other adapters and deployed CDN caching remain unsupported or unverified.
