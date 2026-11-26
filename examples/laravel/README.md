# Laravel local host example

Apache-2.0. Verified with PHP 8.4.28, Composer 2.11.3, Laravel 13.44.1 and
Symfony mime/HttpFoundation/Routing 8.1.12.
Unpublished library connected by development-only mirrored path repository.
Use approved local/temporary tools; do not modify the system PHP installation.

```bash
cd examples/laravel
mkdir -p bootstrap/cache storage/framework/views storage/logs
composer install
php artisan config:cache
php artisan config:clear
# From public/, Laravel's unmodified native development router:
cd public
php -S 127.0.0.1:8080 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php
```

Use the SAME URL with Accept text/html or text/markdown. Explicit registration is
in bootstrap/documents.php, bound by the host provider, not cached executable config.
Ordinary Laravel configuration caching and package discovery remain supported.
The package/provider does not change CSRF/session/authentication policy. The example
retains middleware defaults, adds native auth:demo/can/bindings and host exceptions.
No production session/OAuth provider is implemented.
Current local missing/empty/SP-HTAB-only Accept selects HTML after host policy,
including HTML-only routes. Comma-only/malformed400 and q=0/406 remain unchanged;
see the [contract](../../docs/spec/HTTP_CONTRACT.md).

| URL | Native behavior |
| --- | --- |
| `/` | Shared data, existing Blade view/layout or explicit Markdown |
| `/account`, `/host-account` | Native host auth/can; only account adds a gate |
| `/posts/alice-post` | Native binding, can ownership and shared data |
| `/posts/missing`, `/posts/bob-post` | Native404 / ownership403 before loading |
| `/html-only`, `/wildcard` | HTML-only406 / Vary wildcard |
| `/global-deny`, `/global-error` | Explicitly registered unmatched global401/418 |
| `/error`, `/host-error` | Redacted unexpected500 / intentional host418 |
| `/stream`, `/file` | Native StreamedResponse/BinaryFileResponse, never converted |
| `/unregistered`, `/api/echo`, `/robots.txt` | Outside document negotiation |

X-Example-User alice/bob is CLIENT CONTROLLED for flow tests only, not credential
verification. Bob is denied by native can. Request-local counters prove no protected
loading on denials and one load/zero Blade renders for Markdown. Gate-deny/gate-throw,
load-error/render-error queries test host error policy, not public production controls.

Provider RequestHandled finalization requires cooperating listeners. The ordering
example intentionally proves later named/wildcard writers, stopping and throwing
listeners can bypass/overwrite it; those are NOT compliant host compositions.
For a stronger ordinary host boundary, select public/terminal.php AS index.php at
setup. It calls native Kernel handle, public finalizer, response send and terminate.
It is not a server/proxy and is not selected by client headers. It restores policy
after late/stopped dispatch, but cannot recover an exception that prevents handle
from returning. Do not expose test controls to real private data.

Responsable loading happens before route AFTER-next middleware: after-controller
proves that late403 cannot rewind a load. Make permissions before next or in data
policy. Stream producers own cancellation/error cleanup after headers are sent.

Root tests use native PHP built-in and existing Apache2.4.67 + PHP-FPM 8.4.28 with
unique temp roots/ports. Apache FastCGI flushpackets=on preserves streaming; only
robots.txt bypasses the probe front controller. This is not a deployment/CDN config.
Run php packages/laravel/tests/run.php, node --test tests/laravel.integration.test.mjs
and node --test tests/laravel.package.smoke.test.mjs from root with approved tools.
