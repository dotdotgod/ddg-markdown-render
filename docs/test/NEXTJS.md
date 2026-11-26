# Next.js verification

Current local [contract](../spec/HTTP_CONTRACT.md): missing/empty/SP-HTAB-only Accept
selects HTML, including HTML-only routes; comma-only/malformed input remains 400,
q=0/406 and authorization ordering are unchanged. The shared suite now has 38 cases;
the policy regression passes. Published 0.1.0-alpha.0 retains its old parser.

## Local patch-line refresh (2026-11-26)

Local Next.js 16.4.6 with React 19.3.1 passed 52/52 units, type checks and the
independent local tarball smoke. The separate npm audit of the packed consumer
found zero advisories. Dev and production each passed seven of eight scenario
groups; the same HTML Vary leaf and its parent failed (7/9 TAP nodes passed,
zero skipped). The published Next.js 16.4.2 peer and alpha bytes are unchanged.

## Commands

Use workspace Node.js >=22.23.4 <23 and pnpm 11.25.0, then run from the repository root:

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm test:package
pnpm test:integration
pnpm test:dev
pnpm audit --prod
```

Each integration run copies the example to a unique temporary sibling app, links
the existing dependencies and uses that copy's .next directory. Production builds
the copy before next start; dev uses next dev. Both use ephemeral loopback ports,
disable telemetry, terminate their own child processes and remove the temporary
app. Cancellation also stops build/readiness work. The user's running example and
its generated types/build artifacts are not overwritten.

## Checks

- Unit tests read common JSON fixtures for quality, specificity, exclusions,
  parameters, malformed headers, default HTML and missing Markdown views.
- Unit tests cover case-insensitive Vary merging, wildcard behavior, invalid host
  field declarations and declared fields across success, denial, errors and HEAD.
  Request Vary cannot inject host policy. Authorization-before-load, exception
  redaction, one load per response, host responses and inline escaping are covered.
- Proxy unit tests cover same-origin targets, preserved queries, HTML pass-through,
  unsupported Accept, and prefetch exclusions.
- Server tests cover alternating same-URL representations, static/dynamic pages,
  query strings, 404/400/406, HEAD, unregistered pages, APIs and assets.
- Server tests check public and direct internal authentication, additional view
  denial, private per-user results, challenge/security headers and RSC responses.
- Agent-focused GET/HEAD tests assert Markdown Content-Type, Accept plus declared
  X-Example Vary fields and exact private, no-store headers on public/internal
  success responses. Missing content and additional view denials preserve Vary
  and cache policy too; HTML remains in the full-contract release gate.

## Package boundary

`pnpm test:package` creates a tarball, checks its allowlisted files and Apache
license, installs it in a temporary consumer outside the workspace, and verifies
both ESM export paths and TypeScript declarations. It needs npm registry access
for the pinned Next.js/React peer environment. See [publication](RELEASING.md).

## Host authentication acceptance checklist

Use this checklist when implementing the [authentication guides](../authentication/README.md).
The existing tests verify demo authorization and response handling. Production
session/OAuth providers, MCP interoperability and verified middleware-context
propagation need separate integration tests.

- Web sessions: verify missing, expired and revoked credentials; document/tenant
  permissions; cross-user IDs; direct internal access; and RSC/prefetch paths.
- OAuth/Bearer: reject malformed, expired and revoked tokens, invalid signatures,
  wrong issuer/audience and insufficient scope. Verify current resource permissions,
  not only token validity. Confirm the provider's revocation behavior and limits.
- Mixed credentials: reject bad explicit Bearer credentials without falling back
  silently; test conflicting user identities and the host's documented precedence.
- Authorization ordering: test host protection without a view hook, including
  enforcement at the data boundary. Then test the optional additional view hook.
  An existing denial must stop protected loading/rendering; authorization exceptions
  must fail closed without exposing secrets.
- Responses: compare GET and HEAD for success and denial. Preserve challenge,
  cookie and security headers; verify bodyless HEAD and `Cache-Control: private, no-store`.
- Isolation: alternate users and representations; redact tokens/context from
  output, logs and errors. Verify that changes in resource permissions take effect.
- MCP, if added: test a real client/provider's discovery and consent, resource-bound
  credentials, authorized listings/reads, URI/SSRF rejection and isolated results.
  Confirm no incoming-token passthrough to a separate upstream API. Verify direct
  document HTTP access separately; an MCP connection grants no implicit web access.

## Local policy regression (2026-10-28 UTC)

Node.js 22.23.4 yielded 52 passing units, including38 shared cases and blank-input
boundary checks. Library/example types and independent local package checks pass.
The isolated production build passes; no published artifact was changed.
Each dev/production suite has eight scenario groups: seven pass and the full
Vary contract gate fails only on HTML. Markdown checks preserve Accept and
explicitly declared host fields. Keep the full gate enabled until HTML does too.

These are direct-origin no-store checks, not CDN/cache certification. Sending
Accept: text/markdown alone does not prevent a cache from returning stored HTML.

The tests use `x-example-user` to select alice or bob. Any client can set this
header. These tests verify authorization flow, not credential verification;
do not use the demo header as production authentication.

No generator lifecycle, CDN/deployed caching, external template engines, browser
navigation, production authentication integrations or runtime families beyond
Node.js 22 were verified. The standalone npm tarball install/exports/types are verified.
See [Next.js architecture and blocker](../arch/NEXTJS.md).
