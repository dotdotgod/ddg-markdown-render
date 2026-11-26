<?php
use Dotdotgod\MarkdownRender\Laravel\RegisterDocuments;
use Example\{AfterPolicy, DocumentsController, HostException, HostGlobal, HostProvider};
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\{Exceptions, Middleware};
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Support\Facades\Route;
use Symfony\Component\HttpFoundation\{BinaryFileResponse, Response, StreamedResponse};
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

require_once __DIR__.'/../app/Host.php';
return Application::configure(basePath: dirname(__DIR__))
    ->withProviders([HostProvider::class], withBootstrapProviders: false)
    ->withRouting(using: function (): void {
        Route::get('/api/health', fn () => new Response('ok'));
        Route::match(['GET', 'POST'], '/api/echo', fn () => response()->json(['host' => true]));
        Route::get('/unregistered', fn () => new Response('Ordinary host HTML', 200, ['Content-Type' => 'text/html']));
        foreach (['/', '/html-only', '/error', '/host-error', '/wildcard', '/ordering', '/after-controller'] as $path) {
            $route = Route::get($path, [DocumentsController::class, 'show']);
            if ($path === '/after-controller') $route->middleware(AfterPolicy::class);
        }
        foreach (['/account', '/host-account'] as $path) Route::get($path, [DocumentsController::class, 'show'])->middleware(['auth:demo', 'can:read-document']);
        Route::get('/controller-deny', [DocumentsController::class, 'show'])->middleware('auth:demo');
        Route::get('/posts/{post}', [DocumentsController::class, 'show'])->middleware(['auth:demo', SubstituteBindings::class, 'can:read-document,post']);
        Route::get('/stream', fn () => new StreamedResponse(function (): void {
            file_put_contents(storage_path('stream-runs.log'), "run\n", FILE_APPEND);
            echo 'one'; if (ob_get_level() > 0) ob_flush(); flush(); usleep(250000); echo 'two';
        }, 200, ['Content-Type' => 'text/html; charset=utf-8']));
        Route::get('/stream-error', fn () => new StreamedResponse(function (): void {
            echo 'Partial native stream'; if (ob_get_level() > 0) ob_flush(); flush();
            // Host producer owns resource cleanup and failure after commitment; never create a fresh500.
            throw new \RuntimeException('SECRET committed stream');
        }, 200, ['Content-Type' => 'text/plain; charset=utf-8']));
        Route::get('/file', fn () => new BinaryFileResponse(storage_path('fixture.txt'), 200, ['Content-Type' => 'text/plain; charset=utf-8']));
    })
    ->withMiddleware(function (Middleware $middleware): void {
        // Preserve framework defaults/CSRF/session policy; prepend pure registration before demo global policy.
        $middleware->prepend([RegisterDocuments::class, HostGlobal::class]);
        $middleware->redirectGuestsTo('/existing-login');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->dontReport([\Throwable::class]);
        $exceptions->render(fn (AuthenticationException $e, $request) => $request->header('x-host-login') === 'redirect' ? redirect('/existing-login') : HostGlobal::denial(401, 'Host authentication required'));
        $exceptions->render(fn (AuthorizationException $e) => HostGlobal::denial(403, 'Host policy forbidden'));
        $exceptions->render(fn (HostException $e) => HostGlobal::denial(418, 'Host-owned exception'));
        $exceptions->render(function (\Throwable $e) {
            if ($e instanceof HttpExceptionInterface) return HostGlobal::denial($e->getStatusCode(), 'Host HTTP '.$e->getStatusCode());
            return HostGlobal::denial(500, 'Internal Server Error');
        });
    })->create();
