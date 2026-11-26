# Laravel explicit Markdown views

Unpublished Apache-2.0 local package. Verified with PHP 8.4.28, Composer 2.11.3,
Laravel 13.44.1 and Symfony HttpFoundation 8.1.12. The resolved Symfony graph
requires PHP>=8.4.1; Laravel's own PHP^8.3 requirement is not this adapter's support
claim. No Markdown template engine, credentials or host application is bundled.
Use the local Composer archive, not Packagist. Public namespace/split/SCM are deferred.

## Explicit host setup

Provider discovery registers bindings and a native RequestHandled listener. Prepend
RegisterDocuments before ALL existing global host middleware. Bind a list under
DocumentRegistration::class in an ordinary host service provider, not cached config:

```php
use Dotdotgod\MarkdownRender\Laravel\{DocumentRegistration, RegisterDocuments};
// Host provider register(): alternatively require a server-only bootstrap/documents.php.
$this->app->bind(DocumentRegistration::class, fn () => [new DocumentRegistration(
    fn ($request) => $request->getPathInfo() === '/account', true, ['Cookie'])]);
// bootstrap/app.php withMiddleware callback:
$middleware->prepend(RegisterDocuments::class);
```

Keep matchers pure, exact and method/path-only; registration runs before routes
exist. It does not call the router or load protected data. Declare unmatched paths
explicitly if global host policy denies them. APIs/assets/non-read paths stay native.
Protect every data entrypoint separately. Normal config:cache remains supported;
executable registrations live in the provider/bootstrap, never serialized config.

From an ordinary controller protected by existing auth/can/bindings/resource Gate:

```php
use Dotdotgod\MarkdownRender\Laravel\{MarkdownDocument, Negotiation};
return new MarkdownDocument(
    fn ($request) => loadAuthorizedData($request->user()),
    fn ($data) => response()->view('existing-view', $data),
    fn ($data) => '# '.Negotiation::escapeMarkdownText($data['safeTitle']),
    fn ($request) => additionalPolicy($request), // native Response denies, null permits
);
```

Callbacks are host functions, not exports. Host denial wins before selection/load.
The optional gate applies to BOTH views; a native Response is final, null permits.
Load can return a native Response. Null render means HTML-only and must agree with
registration. HTML callback must return a native Response; only selected HTML runs
Blade. Exceptions retain the host error handler; redact unexpected errors in dev too.
Responsable runs before route middleware resumes AFTER next: decisions that prevent
loading must occur BEFORE next/controller/loader. After-next denial cannot undo load.

## Final response cooperation

The outer middleware and provider mutate the SAME native response, never collect
HTML/file/stream bodies. Final Vary merges early/final response fields plus Accept
and validated/copied declarations, deduplicates and respects wildcard. Incoming Vary
is ignored. Cache-Control is private,no-store (Symfony serializes no-store, private),
and both CDN cache headers are no-store. Native prepare preserves HEAD with no body;
StreamedResponse HEAD never executes its callback. GET/HEAD run equivalent auth/load.

RequestHandled listener order is a HOST cooperation contract, not universally last:
all header-writing listeners must run before policy, none may stop propagation or
throw. Late named/wildcard listeners can overwrite headers; stopping/throwing earlier
listeners bypass the finalizer. Do not alter Dispatcher internals or exception hooks.
ResponsePolicy::finalize($request,$response) is public for the host's final ordinary
listener or immediately before native send; false means unregistered, no mutation.
A host must invoke it AFTER its final header writer. The example's optional terminal.php
uses ordinary Kernel handle -> finalize -> response.send -> kernel.terminate, selected
at host setup rather than by a client header. It recovers late/stopped dispatch when
handle returns, not a thrown event listener that prevents return. Native prepare can
normalize headers/cookies/HEAD framing; unchanged response identity is not a byte-for-byte
promise of every native header. Committed output cannot be repaired.
No config/credential/CSRF/session policy is changed by the provider. No Octane,
Livewire/Inertia, async streams, CDN or production-provider certification is claimed.

Negotiation::negotiate(null|string,bool) follows the shared grammar: absent/empty/
SP-HTAB-only input selects HTML, including HTML-only routes; comma-only/malformed400,
unavailable406 and q=0 rules remain. Repeated fields combine; empty list members
beside valid ranges are ignored. Host policy remains first.
Inline escaping is not URL/code/table/template encoding. See repository example,
Laravel architecture and verification guides for native auth and packaging evidence.
