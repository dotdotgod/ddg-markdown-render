<?php
// OPTIONAL host front controller: select this file as index.php in hosts that need terminal policy.
// This is native Kernel handle/send/terminate, not a server or response proxy. Never select via a request header.
require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$request = Illuminate\Http\Request::capture();
$kernel = $app->make(Illuminate\Contracts\Http\Kernel::class);
$response = $kernel->handle($request);
$app->make(Dotdotgod\MarkdownRender\Laravel\ResponsePolicy::class)->finalize($request, $response);
$response->send();
$kernel->terminate($request, $response);
