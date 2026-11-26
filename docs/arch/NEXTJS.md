# Next.js feasibility spike

## Status and versions

Implementation and public npm alpha publication are approved by the user.
Stable/latest publication and deployments require separate approval.
Local baseline: Node.js 22.23.4, Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3,
and pnpm 11.25.0. The manifests pin framework versions; no compatibility range
beyond the tested version is certified. Apache-2.0 covers project-authored work.
Current local [policy](../spec/HTTP_CONTRACT.md) defaults missing/empty/SP-HTAB-only
Accept to HTML; comma-only/malformed400 and host-first policy remain. Published
0.1.0-alpha.0 still contains the old empty-header parser; 0.1.0-alpha.1 includes the HTML default.

## Repository boundaries

- packages/next: experimental TypeScript npm package, compiled with tsc.
- examples/next: runnable host app and real-server integration test target.
- tests/fixtures/http: language-neutral JSON negotiation inputs and expected results.
- docs/spec, docs/arch and docs/test: maintained public contracts and evidence.

No shared cross-language runtime, other adapters, custom server or framework fork.

## Request path

Host policy -> registered document negotiation -> original HTML page OR same-origin
rewrite -> standard Markdown Route Handler -> authorization -> one load -> renderer.

The host-owned Proxy registers root, /posts/[slug], /account and an HTML-only
route explicitly. Internal endpoints use a routable markdown-internal namespace.
Direct requests are public requests, not trusted internal traffic. The account
handler checks the host's demo authorization function independently; its optional
view gate can only add a denial. HTML also checks authorization at its data boundary.
This spike repeats the inexpensive demo identity check across Proxy and the view;
trusted, reusable host middleware-context propagation is not implemented yet.
The [authentication guides](../authentication/README.md) describe host session,
agent OAuth/Bearer and optional MCP Resource integration without claiming a
production provider or MCP implementation.

Markdown definitions sit next to page.tsx but are imported by manual Route Handlers.
Next does not register markdown.ts automatically. A generator/CLI and wrapper
are deferred until the response-header blocker below is resolved.

RSC and prefetch exclusions use host Proxy matcher conditions plus helper checks
for _rsc, text/x-component and prefetch signals. Next may strip RSC headers inside
Proxy, so in-function header checks alone are insufficient. Exclusions are not an
authorization boundary; loaders still enforce access.

## Blocker: final Vary headers

Real next dev and next build / next start tests show:

- HTML: Next's RSC Vary tokens survive; Proxy Accept and X-Example do not.
- Markdown: the handler's Accept and explicitly declared X-Example survive.
  Declare host fields with view.vary; setting them only in Proxy is insufficient.
- Other tested host/security headers and authentication rejections survive.

The installed Next.js build template app-page-runtime.js calls getVaryHeader and
then res.setHeader('Vary', varyHeader), replacing the Proxy value before HTML
rendering. No installed framework files were modified. Merely adding next.config
headers or Proxy headers does not establish a compliant final response.

MarkdownView.vary is a trusted list of response field names, validated and copied
at handler construction. The response helper merges that list with existing Vary
and Accept on every handler response, including denials, errors and HEAD. It
respects Vary: * and never reads response policy from request Vary headers. Unknown
Proxy values cannot be recovered; the host must declare its dependencies explicitly.

This is a Markdown-side mitigation, not an HTML fix. The user chose to continue
agent-focused work without adding an external response layer. Origin requests
with Accept: text/markdown and the current private, no-store policy pass runtime
checks. An agent header alone cannot stop a cache from serving stored HTML before
the request reaches Next. Keep all layers from storing these responses until
final-header preservation and deployment cache behavior are verified.

The full contract gate remains enabled and fails only on HTML. It is neither
skipped nor treated as a successful compatibility test. A supported final-response
integration or separately approved deployment layer is still needed for full
compliance. The approved npm alpha documents this limitation and targets no-store
operation; it is not a stable/full-contract release. Do not fork Next, silently
add a custom server or claim CDN safety.

## Unverified scope

Automatic route discovery, dev route add/remove, template-engine adapters,
basePath/locales, catch-all/optional routes, route groups, parallel/intercepting
routes, arbitrary host Proxy/config composition, static export, Edge runtime,
CDN cache keys and deployment packaging remain unsupported or unverified.
Node's HTTP tests exercise RSC requests; real browser navigation is not yet tested.
Production authentication and context reuse require further integration work.

## Official references

- [Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [Route Handlers](https://nextjs.org/docs/app/api-reference/file-conventions/route)
- [transpilePackages](https://nextjs.org/docs/app/api-reference/config/next-config-js/transpilePackages)
- [Headers](https://nextjs.org/docs/app/api-reference/config/next-config-js/headers)
