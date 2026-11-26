<?php
namespace Dotdotgod\MarkdownRender\Laravel;

use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Support\ServiceProvider;

/** Native provider discovery; no global route/security/exception-policy changes. */
final class MarkdownServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(ResponsePolicy::class);
        $this->app->bindIf(DocumentRegistration::class, fn () => []);
        $this->app->bind(RegisterDocuments::class, fn ($app) => new RegisterDocuments(
            $app->make(DocumentRegistration::class), $app->make(ResponsePolicy::class)));
    }
    public function boot(): void
    {
        // Best-effort native composition: preceding listeners must not stop/throw, and no later
        // named/wildcard listener may overwrite headers. Hosts can invoke public finalize last.
        $this->app->booted(function (): void {
            $this->app['events']->listen(RequestHandled::class, function (RequestHandled $event): void {
                $this->app->make(ResponsePolicy::class)->finalize($event->request, $event->response);
            });
        });
    }
}
