<?php
namespace Dotdotgod\MarkdownRender\Laravel;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Mutates the native response in place; never reads HTML/file/stream bodies. */
final class ResponsePolicy
{
    public const ATTRIBUTE = self::class.'.registration';
    public const EARLY_VARY = self::class.'.early-vary';

    /** Call from the host's last non-stopping RequestHandled listener or immediately before native send. */
    public function finalize(Request $request, Response $response): bool
    {
        $registration = $request->attributes->get(self::ATTRIBUTE);
        if (!$registration instanceof DocumentRegistration) return false;
        $lines = [...$response->headers->all('vary'), $request->attributes->get(self::EARLY_VARY, ''), 'Accept', ...$registration->vary];
        $fields = [];
        foreach ($lines as $line) foreach (explode(',', $line) as $field) {
            $field = trim($field, " \t");
            if ($field !== '') $fields[strtolower($field)] ??= $field;
        }
        $merged = isset($fields['*']) ? '*' : implode(', ', $fields);
        $response->headers->set('Vary', $merged);
        // Retain already-observed host fields for an additional cooperating terminal finalization.
        $request->attributes->set(self::EARLY_VARY, $merged);
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('CDN-Cache-Control', 'no-store');
        $response->headers->set('Cloudflare-CDN-Cache-Control', 'no-store');
        // Global short-circuits may never reach Router::prepareResponse. Native preparation strips HEAD bodies/callbacks.
        $response->prepare($request);
        return true;
    }
}
