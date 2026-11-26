# ASP.NET Core MVC and Razor Pages integration

Status: unpublished local implementation, both MVC and Razor Pages verified on
SDK10.0.402 / ASP.NET Core10.0.13 / net10.0. See [setup](../../packages/aspnetcore/README.md)
and [verification](../test/ASPNETCORE.md). No Minimal API/Blazor/older targets implied.
Current local [Accept policy](../spec/HTTP_CONTRACT.md) selects HTML for absent/empty/
SP-HTAB-only input, including HTML-only routes. Comma-only/malformed400, q=0/406 and
host-first checks remain. The38-case suite passes; combined native server/artifact checks273/273 pass.

## Native lifecycle

```text
outer UseMarkdownResponsePolicy: register OnStarting first (runs last)
  -> host exception handling -> routing
    -> UseMarkdownDocuments: capture explicit original metadata/early Vary
      -> native authentication/authorization/resource policy
        -> action/page handler returns deferred result
          -> action/page AFTER-handler and BEFORE-result filters
            -> optional restrictive gate -> ModelState -> strict Accept
              -> one shared authorized load -> native HTML OR explicit Markdown
```

MarkdownDocumentAttribute declares availability and validated immutable trusted
Vary names. Explicit metadata is visible before authorization. Capture is request-local
and retained across host exception-path re-execution, even when the endpoint changes.
Only registered GET/HEAD requests acquire document policy. Unregistered/API/asset
and non-read behavior remains host-owned; no route scanning or internal endpoint.

The finalizer merges final and early host Vary, Accept and declarations, deduplicates
case-insensitively, respects wildcard, and enforces all three no-store fields.
It never reads/buffers bodies or trusts incoming Vary. Register it before the host
exception pipeline so downstream OnStarting/header replacement runs before it.

## Deferred result types

DocumentResult<T> derives ActionResult and invokes an ordinary host ViewResult for
HTML. DocumentPageResult<T> derives PageResult directly: the native page invoker
initializes Page/ViewContext/ViewData only for results it recognizes as PageResult.
A generic wrapper around Page() hides this initialization and fails; no manual page
factory/internal patch is used. The data assignment callback runs only for HTML,
then normal PageResult execution preserves PageModel and existing layouts.
Markdown loads once and executes no Razor body/layout, though Page allocation may occur.

MarkdownView<T> holds async Load/Render plus optional restrictive Authorize. The gate
returns a native IActionResult to deny or null to permit; it cannot reverse earlier
host denials. It runs on both views before negotiation/ModelState/load. Host grants
come from HttpContext.User and scoped services, not global state or unsigned headers.
The example's client-controlled identity is not real credential verification.

Data loading occurs only in result execution, not the action/page handler. Native
before/after-handler filters and before-result filters can replace results with load0.
Resource filters AFTER next and result filters AFTER execution run after rendering;
they cannot revoke already-loaded data. The host must make permission decisions earlier.

## Error, HEAD and cancellation boundary

The host owns intentional denials, exception types/status/body/cookies/challenges and
unexpected exception redaction, including authorize/load/Markdown/Razor failures.
No universal library 500 replaces host exception policy. Example re-execution keeps
host418/404 and generic500 with original metadata; native AllowStatusCode404Response
is explicitly enabled for deliberate host404. Committed errors cannot become fresh
500 responses and follow native Kestrel abort semantics.

Synthesized negotiation/Markdown bodies clear stale entity framing/validators before
writing, use UTF-8 lengths, and omit HEAD bytes. Native HTML and denials retain native
Kestrel HEAD suppression. HEAD runs the same filters/gate/load and metadata as GET.
CancellationToken is RequestAborted; loaders/renderers must honor it. No detached
protected work or concurrent writes to one response are supported.

## Packaging and security boundary

The package references only Microsoft.AspNetCore.App, not external runtime packages,
Identity providers, template engines or servers. XML API docs/DLL/README/Apache license
are exact-allowlisted in nupkg; no source/build targets/tools/private caches are shipped.
Independent consumers use a fresh NuGet cache and actual nupkg PackageReference, no
ProjectReference/source fallback, then compile and run both native view families.

Normal NuGet audit covers NuGet dependencies, not the shared runtime or OS. Official
.NET10 release metadata listed SDK10.0.402/runtime10.0.13 as latest active LTS patch
on 2026-10-25 (security release2026-10-13, EOL2028-11-14). The earlier prototype used
10.0.401/10.0.12; production checks were rerun on the current private SDK. This is
baseline evidence, not a universal vulnerability/reachability or deployment certificate.
Public registry ownership/SCM/signing and anonymous public restore remain deferred.
