<?php
namespace Example;

use Closure;
use Dotdotgod\MarkdownRender\Laravel\{MarkdownDocument, Negotiation, ResponsePolicy};
use Illuminate\Auth\GenericUser;
use Illuminate\Foundation\Http\Events\RequestHandled;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\{Auth, Gate, Route};
use Illuminate\Support\ServiceProvider;
use Symfony\Component\HttpFoundation\{Cookie, Response};

final class HostException extends \RuntimeException {}
final class HostGlobal
{
    public function handle(Request $request, Closure $next): Response
    {
        $request->attributes->set('example', (object) ['loads' => 0, 'html' => 0, 'layout' => 0, 'gates' => 0, 'controllers' => 0, 'bindings' => 0]);
        if ($request->getPathInfo() === '/global-deny') return self::denial(401, 'Global host denied');
        if ($request->getPathInfo() === '/global-error') throw new HostException();
        if ($request->header('x-listener-order') === 'late') app('events')->listen(RequestHandled::class, function (RequestHandled $event): void {
            $event->response->headers->set('Vary', 'Late-Host'); $event->response->headers->set('Cache-Control', 'public, max-age=777');
        });
        if ($request->header('x-listener-order') === 'wildcard') app('events')->listen('Illuminate\\Foundation\\Http\\Events\\*', function ($name, $events): void {
            $events[0]->response->headers->set('Vary', 'Wildcard-Host'); $events[0]->response->headers->set('Cache-Control', 'public, max-age=888');
        });
        return $next($request);
    }
    public static function denial(int $status, string $body): Response
    {
        $response = new Response($body, $status, ['Content-Type' => 'text/plain; charset=utf-8', 'Vary' => 'Origin', 'WWW-Authenticate' => 'Example realm="host"']);
        $response->headers->setCookie(new Cookie('host-one', '1', 0, '/', null, false, true));
        $response->headers->setCookie(new Cookie('host-two', '2', strtotime('2031-01-01 UTC'), '/', null, false, true));
        return $response;
    }
}
final class AfterPolicy
{
    public function handle(Request $request, Closure $next): Response { $next($request); return HostGlobal::denial(403, 'After-next denied'); }
}
final class HostProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->bind(\Dotdotgod\MarkdownRender\Laravel\DocumentRegistration::class, fn () => require base_path('bootstrap/documents.php'));
    }
    public function boot(): void
    {
        // Demo-only client-controlled identity, NEVER production credential verification.
        Auth::viaRequest('demo', fn (Request $request) => in_array($request->header('x-example-user'), ['alice', 'bob'], true) ? new GenericUser(['id' => $request->header('x-example-user')]) : null);
        Gate::define('read-document', fn (GenericUser $user, ?object $post = null) => $user->id === 'alice' && ($post === null || $post->owner === $user->id));
        Route::bind('post', function (string $slug): object {
            request()->attributes->get('example')->bindings++;
            if ($slug === 'missing') abort(404);
            return (object) ['slug' => $slug, 'owner' => $slug === 'alice-post' ? 'alice' : 'bob'];
        });
        $this->app['events']->listen(RequestHandled::class, function (RequestHandled $event): bool|null {
            if (!$event->request->attributes->has(ResponsePolicy::ATTRIBUTE)) return null;
            $response = $event->response; $state = $event->request->attributes->get('example');
            $response->headers->set('Vary', 'Origin, origin'); $response->headers->set('Cache-Control', 'public, max-age=999');
            foreach (is_object($state) ? get_object_vars($state) : [] as $name => $value) $response->headers->set('X-'.$name, (string) $value);
            $response->headers->set('X-Content-Type-Options', 'nosniff');
            $response->headers->set('X-Route', $event->request->route()?->uri() ?? 'none');
            $response->headers->setCookie(new Cookie('example', '1', 0, '/', null, false, true));
            $response->headers->setCookie(new Cookie('example-second', '2', strtotime('2031-01-01 UTC'), '/', null, false, true));
            // Explicit negative controls: stopping/late listeners are outside the supported composition.
            if ($event->request->header('x-listener-order') === 'stop') return false;
            if ($event->request->header('x-listener-order') === 'throw') throw new \RuntimeException('SECRET listener');
            return null;
        });
    }
}
final class DocumentsController extends Controller
{
    public function show(Request $request, ?object $post = null): MarkdownDocument|Response
    {
        $state = $request->attributes->get('example'); $state->controllers++;
        if ($request->getPathInfo() === '/controller-deny') { Gate::authorize('read-document'); return HostGlobal::denial(403, 'Controller denied'); }
        if ($request->getPathInfo() === '/host-error') throw new HostException();
        if ($request->getPathInfo() === '/error') throw new \RuntimeException('SECRET handler');
        if (str_contains($request->getPathInfo(), 'account')) Gate::authorize('read-document');
        return new MarkdownDocument(
            function (Request $request) use ($post, $state): array {
                $state->loads++;
                if (str_contains($request->getPathInfo(), 'account')) Gate::authorize('read-document');
                if ($request->query('load-error') !== null) throw new \RuntimeException('SECRET loader');
                return ['title' => ($request->user()?->id ?? 'public').' document'.($post ? ' '.$post->slug : ''), 'query' => $request->query('q', '')];
            },
            function (array $data) use ($state): Response { $state->html++; return new Response(view('document', $data)->render(), 200, ['Content-Type' => 'text/html; charset=utf-8', 'Vary' => 'Cookie']); },
            $request->getPathInfo() === '/html-only' ? null : function (array $data) use ($request): string {
                if ($request->query('render-error') !== null) throw new \RuntimeException('SECRET renderer');
                return '# '.Negotiation::escapeMarkdownText($data['title'])."\n\nQuery: ".Negotiation::escapeMarkdownText($data['query']);
            },
            $request->getPathInfo() === '/account' ? function (Request $request) use ($state): ?Response {
                $state->gates++;
                if ($request->query('gate-throw') !== null) throw new \RuntimeException('SECRET extra gate');
                return $request->query('gate-deny') !== null ? HostGlobal::denial(403, 'Extra gate denied') : null;
            } : null
        );
    }
}
