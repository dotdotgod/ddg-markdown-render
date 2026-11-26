# Nuxt Node SSR example

Private example for the unpublished Apache-2.0 Nuxt adapter. Run from the workspace
with Node 22.23.4 and pnpm 11.25.0:

```bash
pnpm build:nuxt
pnpm --filter @ddg-markdown-render/example-nuxt dev
pnpm test:nuxt
pnpm test:nuxt:dev
pnpm test:nuxt:integration
pnpm test:nuxt:package
```

`/`, `/posts/hello-world?q=...`, `/account`, `/host-account`, `/wildcard` and
`/error` register explicit Markdown views. `/html-only` is registered HTML-only.
`/framework-error` exercises a real SSR exception; `/framework-missing` a native
404. `/early-wildcard` checks an early host Vary wildcard surviving SSR replacement. `/unregistered`, API and
robots.txt remain unregistered. The same URL selects HTML or Markdown using
Accept, not a .md path or query flag. Current local missing/empty/SP-HTAB-only input
selects HTML after host policy, including HTML-only routes. Comma-only/malformed400
and q=0/406 behavior remain; see the [contract](../../docs/spec/HTTP_CONTRACT.md).

`x-example-user: alice|bob` is client-controlled demo identity, NOT authentication.
The host wrapper checks it once and stores the grant in event.context; the shared
loader uses that request-local grant. `x-example-resource: deny` tests host-owned
resource rejection. `/account` adds the restrictive `x-example-hook: deny|throw`
policy; `/host-account` proves host-only protection. Prefetch must not skip either
policy. Never use these headers as production credentials.

The ordinary host-owned Nitro errorHandler string-array configuration preserves
native thrown 401/403/404 and custom body/challenge/two cookies, hides unexpected
exceptions, and explicitly finalizes registered errors immediately before send.
The library does not replace that policy or configured chain.

The Vue server plugin and Markdown view share data loading, not rendered HTML.
Vue uses request-safe Nuxt state for hydration. Markdown does not run Vue and
loads once. The server header plugin deliberately replaces SSR cache/Vary headers
to test finalization, adds counters and two cookies including an Expires comma.

A supported modules:done configuration disables optional client composable
tree-shaking in this example: the stock Nuxt 4.6.2 transform took approximately
22 minutes on the initial build. Runtime selection/security are unchanged; the
isolated verification build takes seconds. No framework files were patched.

Tests create their own temporary app and random port and kill only their process
group. They do not overwrite the example's .nuxt/.output or stop port 3000.
Actual app/edge/CDN deployment and production credential providers are unverified.
