# Laravel verification

Status: unpublished; native PHP built-in, Apache/FPM and independent Composer
artifact consumer are the local test boundaries. PHP support constraint >=8.4.1 <8.5.
No remote Git, Packagist registration, split repository or application deployment.

## Commands

Use the approved temporary PHP/Composer PATH and private HOME/Composer caches.
Do not alter global PHP/extensions or the existing Next server on port3000.

```bash
# examples/laravel:
composer install
composer validate --strict
php artisan config:cache
php artisan config:clear
composer audit --no-dev
# packages/laravel:
composer validate --strict
composer archive --format=zip
# root, approved PHP/Composer + Node22.23.4:
php packages/laravel/tests/run.php
node --test tests/laravel.integration.test.mjs tests/laravel.package.smoke.test.mjs
```

## Local patch-line refresh (2026-11-26)

Verified with temporary PHP 8.4.28 and Composer 2.11.3, Laravel 13.44.1,
Symfony mime/HttpFoundation/Routing 8.1.12 and existing Apache 2.4.67.
The library requires Laravel `^13.40` and HttpFoundation `^8.1.11`; the example
lock, rather than the library range, records the exact verified versions.

| Check | Result |
| --- | --- |
| PHP units | 150 assertions and all 38 fixtures pass |
| Native built-in + Apache/FPM integration | 94/94 TAP nodes pass, no skips |
| Independent ZIP consumer | 46/46 TAP nodes pass, no skips |
| Production Composer audits | Locked host and fresh ZIP library/host graphs pass |
| Composer validation/platform | Strict validation and platform check pass |

The host lock moves symfony/mime from 8.1.7 to 8.1.12; no audit ignore or
assertion relaxation. Session logs and exit codes: `/tmp/sol-laravel.kR9pXH`.

## Historical local policy regression (2026-10-28 UTC)

Current local [policy](../spec/HTTP_CONTRACT.md) selects HTML for missing/empty/
SP-HTAB-only Accept, including HTML-only routes. Comma-only/malformed400, q=0/406
and native host denial precedence stay unchanged. All38 cases and native HTTP/HEAD
policy checks passed. The separately labeled hash predates this change. Audit failures
below were dependency findings, not HTML-default expectation failures.

| Check | Result |
| --- | --- |
| PHP unit assertions | 150, all38 fixtures and blank/invalid boundaries, exit0 |
| Built-in development SAPI | all38 fixtures + native HTTP/auth/HEAD/stream pass; locked-host audit fails |
| Apache FastCGI/FPM SAPI | same HTTP matrix passes; locked-host audit fails |
| Independent file-dist Composer consumer | discovery/config-cache/full FPM matrix pass |
| Combined Node server/package checks | 140 nodes:138 pass/2 fail at locked-host audit boundaries, no skips |
| Production audits | Fresh library/archive-consumer audit clean; unchanged host lock failed on symfony/mime 8.1.7 |
| Composer strict validation/archive | exit0, exact9-file archive allowlist |

The October host audit reported GHSA-vqc8-7275-q272 / CVE-2026-45070 in
symfony/mime (fixed in 8.1.10). The pre-refresh lock resolves mime **8.1.7**, not
8.1.9 as earlier prose stated; Symfony components did not share one patch number.
No lock update or audit ignore was applied in October. The fresh ZIP consumer
resolved a finding-free graph and passed the full FPM matrix. The two parent
SAPI tests failed at the audit boundary after successful HTTP checks.

Unit loader explicitly selects CURRENT package source (ReflectionClass asserts it),
not a stale development mirror. Real host/artifact tests never override autoload:
each source copy performs normal Composer install. Provider empty-default/container
host-override/event registration is covered. Config:cache stays enabled through real
HTTP, then normal config:clear; Closures are in bootstrap/provider, not config.

Current coverage includes missing/empty/OWS/repeated Accept and 38 q/specificity/charset/quoted
expectations, ASCII/HTTP-OWS and C0/DEL quoted boundary tests; invalid syntax400,
unavailable406. Numeric fixture responses are text/plain and load/HTML0. Same URL
selects explicit Markdown or native Blade body/layout with one load and Markdown
Blade/layout0; multibyte query and escaped dynamic slug survive both representations.
Native auth/can/controller/bindings precede negotiation: malformed anonymous401,
ownership403 and missing binding404 all load0. Optional gate deny/throw covers BOTH
views; host-only routes do not inherit extra policy. Errors retain host418/body/
challenge/cookies or redacted500, never SECRET; intentional redirects retain Location
and load0. Concurrent/reused FPM alice/bob requests do not share grants or counters.

GET/HEAD200/400/401/403/404/406/418/500/302 status/type/cache/cookie/challenge/count
parity is checked. Raw TCP probes inspect literal0 bytes after HEAD headers, not
only an HTTP client's automatic HEAD suppression. Exact final Vary tokens include
early/final host fields plus Accept, wildcard wins, request Vary ignored; all three
cache fields checked. Symfony normalizes Cache-Control directive order, not meaning.
Cookie names/values/path/HttpOnly/SameSite/fixedExpires remain checked; time-derived
Max-Age is checked against Expires minus responseDate within2-second rounding.

Stream callbacks are not run by finalization, and HEAD causes zero callback side
effects. Real chunks arrive >=200ms apart rather than buffered concatenation. Native
file bytes are unchanged; UTF-8 Content-Length is checked when the SAPI emits it,
otherwise native framing is retained. Library unit tests preserve native stream/file
response identity. A real postcommit producer failure retains200/partial native
stream/final headers without a new500 or secret output. Producers own disconnect cancellation/cleanup;
no forced interruption or new500 replacement after committed stream is claimed.

Late named/wildcard RequestHandled overwrites, stopped propagation, thrown listeners
and AFTER-next route policy are explicit negative controls. Default provider cannot
universally repair them. A separate host-copy uses ordinary terminal.php AS index:
GET/HEAD late/wildcard/stopped events restore exact Vary including previously observed
host fields, all cache headers, stable cookies, load1/body parity and rawTCPHEAD0.
Public finalize runs after Kernel
handle, preserving body/status/cookies/counts before send/terminate. A thrown event
that prevents handle returning remains outside that cooperation boundary. See
[architecture](../arch/LARAVEL.md); no failing expectation was hidden or skipped.

## Artifact, audit and process isolation

Composer archive includes exactly LICENSE, README.md, composer.json and six src PHP
files; no tests/vendor/storage/cache/secret/local plans. Strict validation and Apache
license equality pass. Example pins exact resolved versions through composer.lock.
The independent consumer installs the inspected ZIP from a native package repository
with exact prerelease metadata and fresh Composer HOME/cache, no path repository or
workspace/source fallback. Provider package manifest/discovery is checked and the
full FPM matrix runs after configuration caching. Required library resolution/audit
is performed separately before the host consumer; no dev/test tooling is installed.

Pre-policy inspected archive SHA256:
`4284955b8a411a130242a08664997a0984d88a8645aa638773469a2b460fd0de`.
Archives may change with documentation/ZIP metadata; each test hashes its own artifact.
No public Packagist restore/SCM/split consistency is claimed. Composer audit excludes
PHP/Apache/OS/security configuration; previous adapters' unresolved gates stay enabled.

Tests use unique temporary roots/random ports/owned process groups and allowlisted
environments. Laravel's unmodified built-in server.php is used; FPM uses existing
Apache native proxy_fcgi with private runtime/mutex paths and flushpackets=on.
Only the robots asset bypasses its focused front controller; not a production app
hosting/CDN certificate. Owned processes stop before directory removal; port3000/
PID19750 is preserved. Vendor/bootstrap caches/storage compiled files/logs are ignored,
while the source file fixture remains visible. No auth/CSRF/session policy override.
