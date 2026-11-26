# Nuxt Node SSR integration

Status: private local implementation; functional dev/production HTTP checks pass.
Not release-ready: the required consumer audit reports minimatch. The local lock
now resolves node-forge 1.4.4; the earlier deepmerge advisory was withdrawn.
See [verification](../test/NUXT.md) and [package setup](../../packages/nuxt/README.md).
Current local [Accept policy](../spec/HTTP_CONTRACT.md) defaults missing/empty/SP-HTAB-only
input to HTML; comma-only/malformed400, q=0/406 and host-first checks remain unchanged.
The current38-case suite passes in dev/production; the required-consumer audit remains red.

## Baseline and boundaries

- Node 22.23.4, pnpm 11.25.0, TypeScript 5.9.3; Nuxt/kit/schema 4.6.4,
  Nitro 2.13.6, H3 1.15.11, Vue 3.5.44, vue-tsc 3.3.13.
- Independent adapter, no Next/Astro runtime or shared cross-framework core.
  Small negotiation/escape functions are ported and checked against common fixtures.
- Nuxt module registers an explicit server-only middleware file and Nitro plugin.
  Functions and grants never enter public runtimeConfig. No automatic routes,
  internal Markdown URLs, template engine, SSG, edge preset or custom server.

## Request and security flow

```text
pure resolver -> request-local document policy
  -> composed host credential/resource policy -> optional restrictive view gate
    -> raw Accept negotiation -> Markdown load once/render, OR ordinary Vue SSR
  -> final response policy
```

Resolve returns handler/both, null/HTML-only or undefined/unregistered. Resolve
registration from the public URL, not early H3 router params or protected data.
The host puts verified grants in event.context. HTML's own shared loader still
checks equivalent access. No global user state or unsigned context forwarding.

Host policy returns Response to deny, or return/await next exactly once. The
wrapper tracks and awaits even an accidentally unreturned continuation, retaining
its delayed denial/error; repeated next fails closed without duplicate loading.
Host post-policy may further deny but cannot turn a view denial into success.
Optional authorize returns Response to deny; any other value, including undefined,
is access. Unexpected exceptions become generic 500s; deliberate native H3 4xx
propagate to the host error handler. Already committed callbacks stop
loading but cannot be repaired; use Response rather than H3 send/end/writeHead.

Prefetch/payload representation bypass retains both host and additional policy on
registered routes. Prefetch never grants access. Internal payload/API/asset routes
are not document registrations and require their own equivalent host protection.
The example verifies demo flow only, not real session/OAuth/MCP credentials.

## Final response lifecycle

Nitro's public beforeResponse hook runs after Vue render:response. A public
Hookable afterEach observer finalizes after subscribers regardless of plugin
registration order. It merges early host Vary snapshots, final Node and Web
Response fields, Accept and validated/snapshotted declared fields. Wildcard wins;
case-insensitive duplicates and untrusted request Vary are excluded.

Nuxt's error handler sends directly, bypassing beforeResponse. The module never
replaces the host's configured error handler or chain. The host composes its own
ordinary Nitro errorHandler and calls exported finalizeDocumentResponse immediately
before normal send. It returns false for unregistered/committed responses, which
keep the host/default behavior. Example configuration uses a real string-array
chain. Deliberate native H3 4xx from host/view/loading reach that handler unchanged;
unexpected middleware/view exceptions become generic 500. The host owns denial
status/body/cookies/challenges and unexpected SSR exception redaction. Without
host cooperation direct-send final headers cannot be guaranteed. No internals patch.

Cache-Control is private, no-store; both CDN cache headers are no-store. The
finalizer preserves status, security/challenge and all cookies, including Expires
commas; streams are passed through, never collected. HEAD discards and cancels Web
streams; producers must implement cancel to release resources. Synthesized errors
remove stale length/encoding/transfer/validator/range metadata. Once headers are
committed, neither status replacement nor final policy is possible.

## Build and package boundary

The example disables optional client composable tree-shaking via the supported
modules:done hook. The initial default transform took about 22 minutes; isolated
builds with the equivalent runtime configuration take seconds. No framework
sources or global SDKs were changed. HTML includes ordinary hydration scripts and
Nuxt state; actual browser interaction remains unverified.

Tarball is private, Apache-2.0, allowlisted to ESM/declarations/README/license.
Framework/kit/schema/H3/Nitro are exact peers, no general runtime dependencies.
Fresh consumers use the real tarball, not workspace links, to import/typecheck,
build and run both representations. Public registry identity and release checks
remain deferred; local package smoke is not publication approval.
