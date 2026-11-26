# Nuxt explicit Markdown views

Private, unpublished local-development package, Apache-2.0. The local pins are Nuxt
4.6.4 Node SSR with Nitro 2.13.6, H3 1.15.11, @nuxt/kit/schema 4.6.4 and Node
>=22.23.4 <23. No Next/Astro runtime or template engine is required.
Do not install this package from a registry yet; build and install its local tarball.

## Server-only setup

```ts
// nuxt.config.ts
import { fileURLToPath } from 'node:url';
export default defineNuxtConfig({
  modules: ['@dotdotgod/markdown-render-nuxt/module'],
  markdownRender: {
    middleware: fileURLToPath(new URL('./server/documents.ts', import.meta.url)),
  },
  nitro: {
    preset: 'node-server',
    errorHandler: [fileURLToPath(new URL('./server/error-handler.ts', import.meta.url))],
  },
});
```

The file below composes existing host policy. Its named host functions are
application code, not library exports. No callbacks or credentials are serialized
into public runtimeConfig.

```ts
// server/documents.ts (not an independently auto-scanned middleware)
import { createMarkdownHandler, createMarkdownMiddleware } from '@dotdotgod/markdown-render-nuxt';
import { getRequestURL } from 'h3';
const account = createMarkdownHandler({
  authorize: ({ event }) => additionalResourcePolicy(event),
  load: ({ event, access }) => loadAuthorizedAccount(event.context.grant, access),
  render: account => '# ' + account.safeTitle,
  vary: ['Cookie'],
});
export default createMarkdownMiddleware({
  resolve: event => getRequestURL(event).pathname === '/account' ? account : undefined,
  host: async (event, next) => {
    const grant = await existingHostAuthenticationAndResourcePolicy(event);
    if (grant instanceof Response) return grant;
    event.context.grant = grant;
    return next();
  },
});
```

Keep the resolver pure: return a handler for both views, null for HTML-only,
undefined for unregistered. Match dynamic routes explicitly using the public URL;
early middleware has no guaranteed router params. Share authorized loaders with
Vue SSR, but never run Vue first for Markdown. Every HTML loader must enforce the
same host policy. Protect other data endpoints independently.

Host policy must return/await next exactly once or return a Web Response to deny; do not
call H3 send/end/writeHead. A view's optional authorize runs on HTML and Markdown,
including prefetch. A returned Response is final; any other value, including
undefined, is access. An already-committed response stops loading but cannot be
repaired or finalized. Accidental fire-and-forget next is awaited so denials cannot
be lost; repeated calls fail closed. Unexpected errors become generic 500s; deliberate
native H3 4xx propagate unchanged to the host error handler.

## HTTP and exported API

- Same public URL, GET/HEAD, strict raw Accept. Missing/empty/SP-HTAB-only values,
  wildcard and ties prefer HTML, including HTML-only routes. Repeated lines combine;
  empty members beside valid ranges are ignored. Comma-only/malformed input is 400;
  no acceptable view is 406. Host policy still runs before selection.
- createMarkdownHandler, createMarkdownMiddleware, negotiate, rawAccept,
  varyAccept, escapeMarkdownText and their types are exported at the root.
  The Nuxt module is the default export of `/module`. finalizeDocumentResponse
  is used alongside the module in host-owned direct-send error handlers.
- Trusted vary arrays are validated/snapshotted. The official Nitro beforeResponse
  finalizer merges existing Node/Web Vary with Accept and declared fields,
  deduplicates and respects `*`. Request Vary is never trusted.
- Final Cache-Control is private, no-store; CDN-Cache-Control and
  Cloudflare-CDN-Cache-Control are no-store. Status, streams, challenge and all
  cookies are retained. HTML is not collected or converted. HEAD has no body.
- The module does not replace configured Nitro error handlers or chains. Direct-send
  errors bypass beforeResponse; your host error handler must call the exported
  finalizer immediately before sending (see the composition below).
- HEAD cancels discarded Web streams; producers must release resources in cancel.
- Prefetch/payload do not select Markdown but must keep equivalent authentication
  and resource policy. Do not register API, asset or internal SSR payload paths as
  documents; the host still protects those data entrypoints.
- escapeMarkdownText handles dynamic inline text only. URLs/code/tables/templates
  need their own encoding; never compile untrusted template source.

## Host error-handler cooperation

This host-owned example preserves deliberate H3 4xx and uses the default policy
for unregistered errors. Keep your own denial body/cookies/challenge construction;
do not replace it with a universal library error policy. This path is required for
registered SSR errors because Nitro beforeResponse does not run after direct send.

```ts
// server/error-handler.ts
import { defineNitroErrorHandler } from 'nitropack/runtime';
import { isError, send, sendWebResponse, setResponseHeaders, setResponseStatus } from 'h3';
import { finalizeDocumentResponse } from '@dotdotgod/markdown-render-nuxt';
export default defineNitroErrorHandler(async (error, event, { defaultHandler }) => {
  if (event.handled || event.node.res.headersSent) return;
  const fallback = await defaultHandler(error, event, { json: true, silent: true });
  const intentional = isError(error) && error.statusCode >= 400 && error.statusCode < 500;
  const response = { body: new Response(event.method === 'HEAD' ? null :
    intentional ? error.message : 'Internal Server Error', {
      status: intentional ? error.statusCode : 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    }) };
  if (finalizeDocumentResponse(event, response)) {
    // This is a new plain-text body, not the failed response entity.
    for (const name of ['content-length', 'content-encoding', 'transfer-encoding', 'etag', 'last-modified', 'content-range', 'accept-ranges', 'content-md5', 'digest']) {
      event.node.res.removeHeader(name);
      response.body.headers.delete(name);
    }
    return sendWebResponse(event, response.body);
  }
  setResponseHeaders(event, fallback.headers);
  setResponseStatus(event, fallback.status, fallback.statusText);
  return send(event, typeof fallback.body === 'string' ? fallback.body : JSON.stringify(fallback.body));
});
```

The helper returns true only for an uncommitted registered document; it leaves
unregistered host responses untouched. Unexpected middleware/view errors become
generic 500; deliberate native H3 4xx reach your error handler unchanged. Do not
throw arbitrary status-shaped objects. If your host writes an error response
without calling finalization, final headers are not guaranteed.

No SSG, edge preset, route discovery/generator, credential provider or deployment
is included. Real final headers must be verified on the supported server. Never
put another header-overwriting response layer after the finalizer.

## Verification

The local lock resolves node-forge 1.4.4. The October fresh-consumer deepmerge finding
(GHSA-gcqx-w48m-w2h4) was withdrawn on 2026-11-16, not suppressed. The tarball
consumer checks its required Nuxt/Nitro graph separately from optional Cloudflare tools.
Import, types, build and production HTTP pass, but the required audit fails on
minimatch GHSA-g3hv-75wg-m249. Do not publish this local package.
