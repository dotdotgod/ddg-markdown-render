# Authentication integration

For developers adding protected Markdown views. The host owns caller authentication
and document authorization. The library connects views to that policy; it provides
no login, credential storage, OAuth server or MCP server.

## Choose an integration

| Guide | Use when | Status |
| --- | --- | --- |
| [Web sessions](WEB_SESSION.md) | A trusted client uses an existing host session | Production session provider unverified |
| [OAuth / Bearer](OAUTH_BEARER.md) | An agent needs a separate, limited access token | Provider integration unimplemented |
| [MCP Resources](MCP_RESOURCE.md) | An existing MCP client reads Markdown over MCP | Optional MCP adapter unimplemented |

Public pages can remain anonymous; Markdown alone does not require authentication.

The [Next.js example](../../examples/next/README.md) verifies authorization ordering
with demo headers. Production session/OAuth providers and MCP interoperability
remain unverified. The [Next Vary release blocker](../arch/NEXTJS.md) still applies.
The [Astro example](../../examples/astro-cloudflare/README.md) also uses demo
headers, reuses request locals and verifies both host-only and extra-view policy.
Local empty/OWS Accept selects HTML after host policy; published alpha is unchanged.
See the [contract](../spec/HTTP_CONTRACT.md).

[Laravel setup](../../packages/laravel/README.md) retains auth/can/bindings before load;
listener/terminal and AFTER-next limits apply. [Rails setup](../../packages/rails/README.md)
retains before_action policy; direct Accept/fresh_when limits apply.
[Axum setup](../../packages/axum/README.md) keeps native host extractors before selection/load.

## Responsibility boundary

| Host application | Library |
| --- | --- |
| Login, sessions, credentials, token issuance, renewal and revocation | Call the optional `authorize` hook and pass its result to `load` |
| Credential verification and user/tenant identity | Stop before `load` and `render` when the hook returns a `Response` |
| Document permissions and protection of every entrypoint | Call `load` once for a selected Markdown response |
| Denial status, body and authentication challenge | Preserve the host response, subject to the header and HEAD rules below |
| Data safe for output and trusted templates | Render an explicit string or asynchronous string |

Response handling preserves host status/body/headers while merging `Accept` into
`Vary` (respecting `*`), enforcing
`Cache-Control: private, no-store`, and omits the body for HEAD. Verify final
headers on the real framework server; the helper alone cannot guarantee
framework header preservation. A view may declare `vary: ['X-Example']` to
retain trusted host dependencies on all Markdown handler responses. Declare field
names in host code, not from request headers; this does not repair HTML Vary.

## Current Next.js hook

After host policy permits a request, the internal Markdown handler runs:

```text
authorize({ request, params })
  -> Response: stop and return the host response
  -> access: negotiate Accept -> load({ request, params, access }) -> render(data)
```

The hook is optional. A returned `Response` stops loading and rendering; any
other value, including `undefined`, becomes `access` rather than a denial. If
`authorize` throws, the handler returns a generic 500 before calling `load`.
Protected views must reject with a `Response` or enforce access in the loader.

The following schematic uses existing library hooks. Implement the three named
host functions yourself; they are not library exports or a runnable OAuth example:

```ts
import { createMarkdownHandler } from '@dotdotgod/markdown-render-next';

export const GET = createMarkdownHandler({
  authorize: ({ request, params }) => authorizeDocument(request, params),
  load: ({ access }) => loadAuthorizedDocument(access),
  render: data => renderDocumentMarkdown(data),
});
export const HEAD = GET;
```

`authorizeDocument` verifies credentials and access to the requested document,
then returns a minimal grant: only the verified identity and permissions the
loader needs. `loadAuthorizedDocument` scopes its query to that grant and returns
only fields safe for output. `renderDocumentMarkdown` renders those fields;
it must not serialize credentials or the access context.

## Astro host composition

Pass the host's existing middleware or official sequence into
createMarkdownMiddleware({ resolve, host, vary }). The library wraps host
authorization before selecting HTML or Markdown and finalizes denials too.
The resolver runs first for pure registration, not protected loading or identity
lookup. Host verification sets request-local grants; the view receives locals
and may add authorize as another gate. Do not replace the locals object or trust
unsigned identity/context headers. HTML loaders enforce equivalent access.
No direct internal Markdown URL is created. Arbitrary host rewrites are unsupported.
See [Astro API and setup](../../packages/astro/README.md).

## Nuxt host composition

The private [Nuxt setup](../../packages/nuxt/README.md) composes host policy inside
createMarkdownMiddleware. Pure registration precedes host checks; verified grants
live in event.context. Optional view authorization runs before HTML and Markdown,
including prefetch/payload bypass. Return/await next once or return Response; do
not commit with H3 send/end. The wrapper awaits accidentally unreturned next and
cannot turn a selected denial into success. HTML loaders and independent data
entrypoints still enforce equivalent access. No unsigned identity headers are
trusted by the library. The example uses demo headers only, not real credentials.
See [Nuxt security/verification](../test/NUXT.md), including its release-blocking audit.

## Go host composition

Wrap the entire host authentication/resource middleware with Document(vary, hostPolicy(NewHandler(view))).
Host denials write ordinary native responses and never call the view. Verified grants
use private typed request-context keys, not unsigned headers/global state. The optional
Authorize callback adds restrictions before strict negotiation on both representations;
Load runs once after access. A returned native Response is final even alongside error,
and its Body is closed; nil access alone is not denial. Callbacks/body producers must
honor cancellation. See [Go setup](../../packages/go/README.md) and
[wire/race verification](../test/GO.md). Demo identity headers are not real credentials.

## ASP.NET Core host composition

Keep native authentication/authorization/resource and action/page filters. Register
UseMarkdownResponsePolicy before host error handling/routing, UseMarkdownDocuments
after routing before authentication, and explicit MarkdownDocument metadata on
controllers/PageModels. Return deferred DocumentResult or DocumentPageResult so
before/after-handler filters can deny before loading. The optional gate returns a
native IActionResult to deny, null to permit, on both views. Use HttpContext.User
and scoped grants; the example's client-controlled identity is not authentication.
Host exception policy retains custom denials and must redact unexpected authorize/
load/render/Razor errors. Resource AFTER-result callbacks cannot revoke already
loaded data. See [setup](../../packages/aspnetcore/README.md) and [verification](../test/ASPNETCORE.md).

## Spring MVC host composition

Register DocumentFilter around the native Security chain for REQUEST/ERROR/FORWARD.
Controllers return ModelAndView with a deferred MarkdownView; native controller
PreAuthorize/PostAuthorize and host postHandle run before the shared load. Use the
injected authorized service proxy, not self-invocation. Route/controller permission
must precede negotiation; service-only authorization cannot give denial precedence
over malformed Accept. Loader PostAuthorize cannot prevent the fetch it runs after.
Domain returnObject expressions need deliberate migration when the controller now
returns ModelAndView. Optional gates deny with a native View or permit with null.
The library never changes sessions/CSRF or error policy; the host redacts unexpected
failures. Basic accounts are local fixtures, not a production provider. See
[setup](../../packages/spring/README.md) and [verification](../test/SPRING.md).

## Composition and access rules

- HTML and Markdown enforce equivalent resource access policies, even when they
  use different credentials. A scope alone does not prove access to a particular
  document, owner or tenant.
- Call markdownProxy only after host policy on registered document routes. If the
  host Proxy denies an agent, a later view hook cannot override that denial. Update
  host credential policy explicitly when adding a different agent credential.
- Protect direct internal URLs and data loaders, including requests excluded from
  representation negotiation such as RSC/prefetch traffic. A rewrite is not proof
  that authentication ran; client-supplied identity/context headers are untrusted.
- Reuse verified host context where the host can establish its origin and lifetime.
  Next's demo rechecks identity; Astro reuses host locals in the same request.
  Do not invent an unsigned context header.
- If multiple credentials are accepted, document precedence and reject invalid
  explicit credentials rather than silently falling back to a cookie or anonymity.
- Keep personalized responses `private, no-store`. `Vary: Accept` separates
  representations, not users. Never share private results or authentication
  contexts across users in caches.
- Host token/session management owns CSRF protection for cookie-authenticated
  mutations, rate limits, secure storage and auditing. Keep document reads read-only.

## Verification

Use the [host-integration checklist](../test/NEXTJS.md#host-authentication-acceptance-checklist)
before claiming support. Tests demonstrate demo host policy, not real OAuth,
session or MCP providers.
