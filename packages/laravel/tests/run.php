<?php
$loader = require dirname(__DIR__, 3).'/examples/laravel/vendor/autoload.php';
// Unit tests exercise current source, not the development Composer mirror. Artifact tests never override autoload.
$loader->setPsr4('Dotdotgod\\MarkdownRender\\Laravel\\', dirname(__DIR__).'/src');
use Dotdotgod\MarkdownRender\Laravel\{DocumentRegistration, MarkdownDocument, Negotiation, RegisterDocuments, ResponsePolicy};
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\{BinaryFileResponse, Response, StreamedResponse};

$count = 0;
function check(bool $ok, string $message): void { global $count; $count++; if (!$ok) throw new RuntimeException($message); }
check(realpath((new ReflectionClass(\Dotdotgod\MarkdownRender\Laravel\MarkdownServiceProvider::class))->getFileName()) === realpath(dirname(__DIR__).'/src/MarkdownServiceProvider.php'), 'current source provider');
$app = new \Illuminate\Foundation\Application(dirname(__DIR__, 3).'/examples/laravel');
$app->instance('events', new \Illuminate\Events\Dispatcher($app));
$provider = new \Dotdotgod\MarkdownRender\Laravel\MarkdownServiceProvider($app);
$provider->register();
check($app->make(DocumentRegistration::class) === [], 'empty default registration binding');
$app->bind(DocumentRegistration::class, fn () => [new DocumentRegistration(fn () => true)]);
$provider->register();
check(count($app->make(DocumentRegistration::class)) === 1, 'host override preserved by bindIf');
$provider->boot(); $app->boot();
$eventRequest = Request::create('https://example.com/host');
$eventRequest->attributes->set(ResponsePolicy::ATTRIBUTE, $app->make(DocumentRegistration::class)[0]);
$eventResponse = new Response('host');
$app['events']->dispatch(new \Illuminate\Foundation\Http\Events\RequestHandled($eventRequest, $eventResponse));
check($eventResponse->headers->get('Vary') === 'Accept', 'native event finalizer registration');
foreach (json_decode(file_get_contents(dirname(__DIR__, 3).'/tests/fixtures/http/accept.json'), true, flags: JSON_THROW_ON_ERROR) as $fixture)
    check(Negotiation::negotiate($fixture['accept'], $fixture['hasMarkdown']) === $fixture['expected'], $fixture['name']);
foreach (["\n", "\r\n", " \t\n", "\xc2\xa0", "text/markdown\n", "text/markdown;q=1\n", "\xc2\xa0text/markdown", "text/maKdown", "text/markdown;q=١"] as $raw) check(Negotiation::negotiate($raw) === 400, 'ASCII boundary');
foreach ([0, 1, 8, 10, 13, 31, 127] as $byte) foreach (['', '\\'] as $escape) foreach (['text/markdown;x=', 'text/markdown;q=1;x='] as $prefix)
    check(Negotiation::negotiate($prefix.'"'.$escape.chr($byte).'"') === 400, 'quoted control');
check(Negotiation::negotiate('text/markdown;q=1;x="a,b;c"') === 'markdown', 'quoted extension');
check(Negotiation::escapeMarkdownText("[x]<&\r\n# 한글") === '\\[x\\]\\<\\& \\# 한글', 'escape');
foreach (['', 'bad name', 'Origin, Accept', "X-Test\n", 'X-Key'] as $field) {
    try { new DocumentRegistration(fn () => true, true, [$field]); throw new RuntimeException('accepted invalid'); }
    catch (InvalidArgumentException) { $count++; }
}
$fields = ['Cookie']; $registration = new DocumentRegistration(fn () => true, true, $fields); $fields[] = 'Late';
check($registration->vary === ['Cookie'], 'snapshot');
$policy = new ResponsePolicy();
foreach (['GET', 'HEAD'] as $method) foreach (['text/html', 'text/markdown', 'broken'] as $accept) foreach ([false, true] as $deny) {
    $request = Request::create('https://example.com/account', $method, server: ['HTTP_ACCEPT' => $accept]);
    $loads = 0; $html = 0;
    $middleware = new RegisterDocuments([$registration], $policy);
    $response = $middleware->handle($request, function ($request) use (&$loads, &$html, $deny) {
        return (new MarkdownDocument(
            function () use (&$loads) { $loads++; return 'safe'; },
            function ($data) use (&$html) { $html++; return new Response($data, 200, ['Content-Type' => 'text/html']); },
            fn ($data) => '# '.$data,
            fn () => $deny ? new Response('Host denied', 403) : null
        ))->toResponse($request);
    });
    check($response->getStatusCode() === ($deny ? 403 : ($accept === 'broken' ? 400 : 200)), 'status');
    check($loads === ($deny || $accept === 'broken' ? 0 : 1), 'load once');
    check($html === (!$deny && $accept === 'text/html' ? 1 : 0), 'selected HTML');
    check($response->headers->get('Vary') === 'Accept, Cookie', 'vary');
    if ($method === 'HEAD') check($response->getContent() === '', 'HEAD empty');
}
foreach (['GET', 'HEAD'] as $method) {
    $request = Request::create('https://example.com/stream', $method); $request->attributes->set(ResponsePolicy::ATTRIBUTE, $registration);
    $runs = 0; $response = new StreamedResponse(function () use (&$runs) { $runs++; echo 'stream'; });
    $original = $response; $policy->finalize($request, $response); check($response === $original && $runs === 0, 'no eager stream');
    ob_start(); $response->sendContent(); $body = ob_get_clean(); check($runs === ($method === 'HEAD' ? 0 : 1), 'native HEAD stream');
    check($body === ($method === 'HEAD' ? '' : 'stream'), 'stream content');
}
$request = Request::create('https://example.com/file'); $request->attributes->set(ResponsePolicy::ATTRIBUTE, $registration);
$file = new BinaryFileResponse(__FILE__); $policy->finalize($request, $file); check($file->getFile()->getPathname() === __FILE__, 'same file');
$request = Request::create('https://example.com/api'); $response = new Response('ordinary'); check(!$policy->finalize($request, $response), 'unregistered untouched');
$request->attributes->set(ResponsePolicy::ATTRIBUTE, $registration); $response->headers->set('Vary', 'Origin');
$policy->finalize($request, $response); $response->headers->set('Vary', 'Late-Host'); $policy->finalize($request, $response);
check($response->headers->get('Vary') === 'Late-Host, Origin, Accept, Cookie', 'terminal preserves previously observed host fields');
echo "PASS $count assertions; all38 fixtures; native response/gate/HEAD/stream boundaries\n";
