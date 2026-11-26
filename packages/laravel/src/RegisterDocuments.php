<?php
namespace Dotdotgod\MarkdownRender\Laravel;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Prepend before all host-global policy. Exceptions remain in Laravel's native error pipeline. */
final class RegisterDocuments
{
    private array $documents;
    public function __construct(array $documents, private ResponsePolicy $policy)
    {
        foreach ($documents as $document) if (!$document instanceof DocumentRegistration) throw new \InvalidArgumentException('Expected DocumentRegistration');
        $this->documents = array_values($documents);
    }
    public function handle(Request $request, Closure $next): Response
    {
        if (in_array($request->getMethod(), ['GET', 'HEAD'], true)) foreach ($this->documents as $document) {
            if (($document->matches)($request)) { $request->attributes->set(ResponsePolicy::ATTRIBUTE, $document); break; }
        }
        $response = $next($request);
        if ($request->attributes->has(ResponsePolicy::ATTRIBUTE)) {
            $request->attributes->set(ResponsePolicy::EARLY_VARY, implode(',', $response->headers->all('vary')));
            $this->policy->finalize($request, $response);
        }
        return $response;
    }
}
