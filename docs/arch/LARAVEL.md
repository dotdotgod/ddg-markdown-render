# Laravel native integration

Status: unpublished local adapter, PHP 8.4.28 / Composer 2.11.3 / Laravel 13.44.1 /
Symfony HttpFoundation 8.1.12. The selected graph requires PHP>=8.4.1, not Laravel's
wider PHP^8.3 minimum. See [setup](../../packages/laravel/README.md) and
[verification](../test/LARAVEL.md). No Packagist/split/publication or deployment.
Current local [Accept policy](../spec/HTTP_CONTRACT.md) selects HTML for missing/empty/
SP-HTAB-only input, including HTML-only routes. Comma-only/malformed400, q=0/406 and
native host denial precedence remain. The38-case HTTP/artifact policy checks pass;
locked-host and fresh archive-consumer audits passed after the 2026-11-26 refresh.

## Host-owned request pipeline

```text
pure early RegisterDocuments before global host middleware
 -> native auth / can / SubstituteBindings / controller Gate
 -> controller returns MarkdownDocument (Responsable), without loading
 -> optional restrictive gate on BOTH views -> strict raw Accept
 -> shared authorized load once -> existing Blade HTML OR explicit Markdown
 -> outer response policy -> RequestHandled backstop -> native prepare/send
```

Registration uses an explicit method/path matcher list bound under
DocumentRegistration::class in a host provider, optionally loaded from a server-only
bootstrap file. The package supplies an empty default. No executable Closure enters
cached config; normal config:cache/clear and provider discovery work. Registration
never invokes the router/auth/protected loader; global denials can occur before
routing, including explicitly registered paths with no route. No automatic discovery,
internal Markdown URL, scraping or language-shared runtime exists.

MarkdownDocument requires native Response HTML callback, explicit string Markdown
callback (null for HTML-only) and shared loader. Optional authorize returns Response
to deny or null to allow; loader may return a native Response too. Native earlier
denial is final. Exceptions follow host handlers, which must redact unexpected
failures even in development, preserving intentional status/body/cookies/challenge.
No universal library500 overrides host policy or single Exceptions::respond callback.

Native can/controller/binding checks precede selection/load. Responsable is resolved
INSIDE Router::prepareResponse before route middleware resumes AFTER next: after-next
permission revocation cannot guarantee load0. Decisions that prevent protected data
loading must occur before next/controller/loader, not after rendering. Request-local
grants reuse native request user/attributes; no global identity or unsigned forwarding.
Example demo headers verify flow only, not production credentials or sessions.

## Final headers and supported composition

ResponsePolicy mutates the SAME native Response, including StreamedResponse and
BinaryFileResponse; it never reads getContent or runs callbacks to inspect bodies.
It merges response/early host Vary + Accept + validated/copied trusted fields,
deduplicates and preserves wildcard. Incoming Vary is ignored. Cache-Control is
private,no-store (Symfony canonical serialization no-store, private); both CDN
cache fields are no-store. Native prepare is essential for global short-circuit
HEAD: it suppresses bytes and stream callbacks without bypassing authorization.
Native prepare may normalize headers/cookies/framing; identity preservation does
not promise literal identical header serialization. Max-Age derives from fixed
Expires against the current native clock, so tests compare stable cookie attributes
and separately bound Max-Age against Expires minus response Date.

Provider registration through public app.booted is best-effort, NOT universally last.
All preceding RequestHandled listeners must complete without false/throw; no later
named/wildcard listener may overwrite headers. Dispatcher priorities/internals are
not patched. The public finalize(request,response) lets a cooperating host call
policy after its last header writer, immediately before native send. The optional
ordinary terminal front controller proves handle -> finalize -> send -> terminate
recovers late/stopped dispatch; selection is host setup, never a request-controlled
library option. It cannot repair a listener exception that prevents handle returning.
Negative lifecycle controls remain explicit unsupported boundaries, not green compliance.

Streams preserve incremental delivery; Apache uses normal flushpackets=on. HEAD
never invokes the stream callback. File bytes and native Content-Length/Range
semantics stay native; SAPI may choose chunked delivery. Once committed, body errors
cannot become a fresh500. Producers own cancellation, resource closing and output
errors; arbitrary blocking streams, Octane/long-lived workers, async/SSE/sendfile,
Livewire/Inertia and deployed cache behavior are not certified.

## Packaging and security

Library depends on the actual Laravel framework + HttpFoundation used by provider
and response APIs; no application skeleton/template engine/server/auth provider is
bundled. Composer PSR-4 and provider discovery metadata, six source files, README,
composer.json and Apache license form the explicit archive. Example's path mirror
is development-only. A fresh consumer restores the real file-dist ZIP without
path/workspace/source autoload override, discovers the provider, caches normal
configuration and reruns FPM HTTP. Public repository/Packagist ownership is omitted,
not fabricated. Audits run independently. The pre-refresh host lock used mime 8.1.7
and failed on GHSA-vqc8-7275-q272; the refreshed 8.1.12 host and fresh archive
consumer graphs both passed without an audit ignore.
Clean Composer advisories do not certify PHP/Apache/OS, reachability or deployment.
