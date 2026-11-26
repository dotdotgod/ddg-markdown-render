# ASP.NET Core explicit HTML/Markdown views

Unpublished local-development package, Apache-2.0. Verified with SDK **10.0.402**,
ASP.NET Core **10.0.13**, `net10.0`. Both MVC and Razor Pages are supported.
The library references only `Microsoft.AspNetCore.App`; no external runtime packages,
Markdown engine, credential provider or application server is bundled.
Public NuGet identity/ownership and publication remain unverified. Use a local nupkg.

## Host pipeline

```csharp
app.UseMarkdownResponsePolicy(); // FIRST, before the host exception pipeline
app.UseExceptionHandler("/existing-host-error");
app.UseRouting();
// Any established host response Vary fields can be set here before capture.
app.UseMarkdownDocuments();      // AFTER routing, BEFORE native auth
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapRazorPages();
```

Keep your existing authentication, resource/action/page filters, exception policy,
security headers, challenges and cookies. Error responses re-executed at a different
endpoint retain the original document metadata. Your exception handler must redact
unexpected authorize/load/render/Razor failures, including development responses.
The library does not replace host exceptions with a universal 500 or override an
intentional host status/body. Configure native `AllowStatusCode404Response` when
an error handler deliberately returns 404. Once headers start, errors cannot become
a fresh response; let the framework abort or apply the host's streaming policy.

## MVC

```csharp
[MarkdownDocument(true, "Cookie")]
[Authorize(Policy = "DocumentAccess")]
public IActionResult Account() => new DocumentResult<AccountData>(new()
{
    // Host delegates; reuse HttpContext.User or verified request-scoped grants.
    Authorize = AdditionalResourcePolicy, // optional, runs for BOTH views
    Load = LoadAuthorizedAccount,
    Render = (data, cancellation) => ValueTask.FromResult("# " +
        Negotiation.EscapeMarkdownText(data.SafeTitle)),
}, data => View("Account", data));
```

`MarkdownView<T>.Load` is `Func<HttpContext,CancellationToken,ValueTask<T>>`.
`Render` is `Func<T,CancellationToken,ValueTask<string>>?` (null means HTML-only).
`Authorize` is `Func<HttpContext,CancellationToken,ValueTask<IActionResult?>>?`:
null permits; a native result is final and prevents loading. It only adds a gate;
ordinary host denials and native filters run first. ModelState errors become 400
before loading. The optional gate still runs before malformed Accept/model errors.
Callbacks must honor cancellation and must not start writes/retained background work.

The action must **return a deferred result without loading data**. Native action/
page before- and after-handler filters and before-result filters can then deny with
load/render zero. Resource filters after `await next()` and result filters after
execution are too late to revoke a response that already loaded/rendered.

## Razor Pages

```csharp
[MarkdownDocument(true, "Cookie")]
[Authorize(Policy = "DocumentAccess")]
public sealed class AccountModel : PageModel
{
    public AccountData? Data { get; private set; }
    public IActionResult OnGet() => new DocumentPageResult<AccountData>(new()
    {
        Load = LoadAuthorizedAccount,
        Render = RenderAccountMarkdown,
    }, data => Data = data);
}
```

Use `DocumentPageResult<T>` directly, not an ActionResult wrapper around Page().
It derives from PageResult so the native invoker initializes Page/ViewContext and
retains existing layouts. Assign runs only for HTML. Markdown loads once and runs
neither Razor body nor layout; the framework may still allocate a Page instance.

## HTTP policy and limits

- Register document metadata explicitly. HasMarkdown must agree with Render presence;
  use `[MarkdownDocument(false, "Cookie")]` plus null Render for HTML-only.
- Registered GET/HEAD use strict raw Accept. Missing/empty/SP-HTAB-only input,
  wildcards and ties prefer HTML, including HTML-only routes. Repeated fields combine;
  empty members beside valid ranges are ignored. Comma-only/malformed input is 400;
  no acceptable view is 406. Query format, suffixes and User-Agent do not select views.
- Vary declarations are validated ASCII field names and immutable snapshots.
  Final Vary merges early and final host fields, Accept and declarations, removes
  case-insensitive duplicates and respects `*`. Incoming Vary is never trusted.
- Final Cache-Control is private, no-store; both CDN cache fields are no-store.
  Status, challenge, cookies and native streams stay host-owned. No body collection,
  HTML conversion, internal Markdown URL, route discovery or redirects are added.
- HEAD runs the same loading/authorization/selection and retains representation
  metadata with no wire body. Native Kestrel suppresses native HTML/denial bodies.
- `Negotiation.Negotiate(string?,bool)` is independently callable; null is missing.
  `Negotiation.EscapeMarkdownText` is for inline text, not URLs/code/templates.
- Middleware must keep the order above and avoid later outer header replacement.
  Unregistered/API/assets and non-read methods are not negotiated or finalized.

See the repository example, ASP.NET Core architecture and verification guides.
No production authentication provider, TLS/CDN deployment, Minimal API, Blazor or
older target framework is certified by these local checks.
