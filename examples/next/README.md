# Next.js example

Minimal App Router feasibility example, also used by real-server tests.
Current local [policy](../../docs/spec/HTTP_CONTRACT.md): missing/empty/SP-HTAB-only
Accept selects HTML after host checks, including HTML-only routes. Comma-only and
malformed input stays 400; published 0.1.0-alpha.0 has not received this source change.

## Run

From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm dev:example
curl -H 'Accept: text/html' http://127.0.0.1:3000/
curl -H 'Accept: text/markdown' http://127.0.0.1:3000/
curl -H 'Accept: text/markdown' 'http://127.0.0.1:3000/posts/hello-world?q=hello'
curl -H 'Accept: text/markdown' -H 'x-example-user: alice' http://127.0.0.1:3000/account
```

The root and post pages share loaders with their explicit markdown.ts views.
Internal Route Handlers are registered manually and declare vary: ['X-Example']
to preserve the example host field on final Markdown responses. An HTML-only
registered page, an unregistered page and health API show pass-through boundaries.

Use curl -i with Accept: text/markdown to inspect Content-Type, Vary: Accept,
X-Example and Cache-Control: private, no-store. GET and HEAD are tested on the
public and direct internal Markdown URLs. HTML still loses the Proxy Vary fields.

## Safety and status

x-example-user is a local demo identity selector, not real authentication. Anyone
can set it. Never deploy this example with private real data. Host checks protect
both /account and the directly accessible /markdown-internal/account path; the
view's optional gate can additionally deny access.

The [Vary contract blocker](../../docs/arch/NEXTJS.md) is unresolved, so the adapter
and this example are not production-ready. No external template engine is needed;
renderers use explicit string templates and escape dynamic inline text.

## Replace demo authentication

Choose an [authentication guide](../../docs/authentication/README.md) for existing
web sessions, separate agent OAuth/Bearer credentials or optional MCP Resources.
The demo has no session/OAuth provider or MCP adapter. Before claiming support
for a real integration, complete the
[host acceptance checklist](../../docs/test/NEXTJS.md#host-authentication-acceptance-checklist).
