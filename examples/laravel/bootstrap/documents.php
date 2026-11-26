<?php
use Dotdotgod\MarkdownRender\Laravel\DocumentRegistration;
return [
    new DocumentRegistration(fn ($request) => $request->getPathInfo() === '/html-only', false, ['Cookie', 'X-Example']),
    new DocumentRegistration(fn ($request) => $request->getPathInfo() === '/wildcard', true, ['*']),
    new DocumentRegistration(fn ($request) => in_array($request->getPathInfo(), ['/', '/account', '/host-account', '/controller-deny', '/error', '/host-error', '/global-deny', '/global-error', '/stream', '/stream-error', '/file', '/ordering', '/after-controller'], true) || preg_match('~\A/posts/[^/]+\z~D', $request->getPathInfo()) === 1, true, ['Cookie', 'X-Example']),
];
