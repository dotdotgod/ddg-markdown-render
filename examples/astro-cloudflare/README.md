# Astro + Cloudflare Workers example

Private, local-only experimental host. The library's published @alpha install is
verified; unintended latest-tag cleanup is blocked by npm E403. This host is not deployed.
Apache-2.0. Current local source defaults missing/empty/SP-HTAB-only Accept to HTML;
local dev/preview each pass38/38 cases. The published alpha artifact is unchanged.
Local testing is not full-contract or production certification.

Use Node.js >=22.23.4 <23 and pnpm 11.25.0 from the workspace root:

```bash
pnpm install --frozen-lockfile
pnpm test:astro
pnpm typecheck:astro
pnpm test:astro:package
pnpm dev:astro
pnpm test:astro:dev
pnpm test:astro:integration
```

The last two commands retain the empty-header fixture with the approved HTML default,
while comma-only/malformed input still requires 400. They build unique temporary
sibling apps on loopback ports and clean up only their own
processes/artifacts. The existing Next server on port 3000 is not stopped.

Routes: `/`, `/posts/hello-world?q=ok`, `/account` (host plus view gate),
`/host-account` (host-only), `/html-only`, `/wildcard`, `/error`, `/unregistered`,
`/api/health`, `/api/echo` (POST), and `/robots.txt`. All document pages are
on-demand, not prerendered. Markdown definitions are explicitly imported by the
host resolver; no internal Markdown URL is created.

`x-example-user: alice|bob` selects demo identities, not verified credentials.
Never use this header scheme with real private content. Headers beginning with
`x-example-` exercise denials/exceptions; internal identity headers are ignored.
Per-request counters are test instrumentation, not global state.

The official adapter runs local workerd. Sessions, image bindings, remote bindings
and state persistence are disabled. The compatibility date is pinned to 2026-10-19,
the installed binary's newest supported date. No account resources are provisioned
and no deployment command is included.

At the same `/` URL, `Accept: text/html` returns HTML 200 and
`Accept: text/markdown` returns Markdown 200 in dev and preview. No extra Accept
forwarding setting is needed in the tested local configuration.

```bash
curl -i -H 'Accept: text/html' http://localhost:4321/
curl -i -H 'Accept: text/markdown' http://localhost:4321/
```

See the [library setup](../../packages/astro/README.md) and
[verification](../../docs/test/ASTRO.md) for local policy and historical release evidence.
An upstream lost-empty-field distinction no longer changes local selection; real
Cloudflare edge/CDN behavior remains unverified.

