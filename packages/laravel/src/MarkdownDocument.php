<?php
namespace Dotdotgod\MarkdownRender\Laravel;

use Closure;
use Illuminate\Contracts\Support\Responsable;
use Symfony\Component\HttpFoundation\Response;

/** Return from an authorized controller without loading. HTML remains a native host callback. */
final class MarkdownDocument implements Responsable
{
    public function __construct(private Closure $load, private Closure $html, private ?Closure $render, private ?Closure $authorize = null) {}

    public function toResponse($request): Response
    {
        $registration = $request->attributes->get(ResponsePolicy::ATTRIBUTE);
        if (!$registration instanceof DocumentRegistration) throw new \LogicException('Register document middleware before host policy');
        if ($registration->hasMarkdown !== ($this->render !== null)) throw new \LogicException('Registration/view availability mismatch');
        if ($this->authorize !== null) {
            $denial = ($this->authorize)($request);
            if ($denial !== null) {
                if (!$denial instanceof Response) throw new \LogicException('Additional authorization must return Response or null');
                return $denial;
            }
        }
        $accept = $request->headers->has('accept') ? implode(',', $request->headers->all('accept')) : null;
        $selection = Negotiation::negotiate($accept, $registration->hasMarkdown);
        if (is_int($selection)) return new Response($selection === 400 ? 'Bad Request' : 'Not Acceptable', $selection, ['Content-Type' => 'text/plain; charset=utf-8']);
        $data = ($this->load)($request);
        if ($data instanceof Response) return $data;
        if ($selection === 'html') {
            $response = ($this->html)($data, $request);
            if (!$response instanceof Response) throw new \LogicException('HTML callback must return a native Response');
            return $response;
        }
        return new Response(($this->render)($data), 200, ['Content-Type' => 'text/markdown; charset=utf-8']);
    }
}
