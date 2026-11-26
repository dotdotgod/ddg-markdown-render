import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { test } from 'node:test';
import { createError, createEvent } from 'h3';
import { createMarkdownHandler, createMarkdownMiddleware, escapeMarkdownText, finalizeDocumentResponse, negotiate, rawAccept, varyAccept } from '../dist/index.js';

const fixtures = JSON.parse(await readFile(new URL('../../../tests/fixtures/http/accept.json', import.meta.url), 'utf8'));
for (const fixture of fixtures) test(fixture.name, () => assert.equal(negotiate(fixture.accept, fixture.hasMarkdown), fixture.expected));
test('only empty HTTP OWS defaults to HTML, not other whitespace', () => {
  for (const accept of ['\n', '\r\n', ' \t\n', '\u00a0']) assert.equal(negotiate(accept), 400);
  assert.equal(negotiate(',text/markdown'), 'markdown');
});

function event(accept = 'text/markdown', method = 'GET') {
  const req = new IncomingMessage(new Socket());
  req.method = method; req.url = '/posts/hello?q=ok'; req.headers = { host: 'example.com' };
  req.rawHeaders = accept === null ? [] : ['Accept', accept];
  return createEvent(req, new ServerResponse(req));
}
async function run(middleware, input) {
  const response = { body: await middleware(input) };
  finalizeDocumentResponse(input, response);
  return response.body;
}

test('portable pure helpers, raw missing/empty/multiple fields and escaping', async () => {
  for (const file of ['negotiate', 'escape']) assert.equal(await readFile(new URL('../src/runtime/' + file + '.ts', import.meta.url), 'utf8'), await readFile(new URL('../../astro/src/' + file + '.ts', import.meta.url), 'utf8'));
  assert.equal(rawAccept(event(null)), null); assert.equal(rawAccept(event('')), '');
  const input = event(); input.node.req.rawHeaders.push('aCcEpT', 'text/html;q=0.5');
  assert.equal(rawAccept(input), 'text/markdown,text/html;q=0.5');
  assert.equal(escapeMarkdownText('[x]<&'), '\\[x\\]\\<\\&');
});

test('Vary validates, snapshots, deduplicates and respects wildcard', async () => {
  for (const name of ['', 'bad name', 'Origin, Accept', 'X-Test\n']) {
    assert.throws(() => createMarkdownHandler({ vary: [name], load: () => '', render: x => x }));
    assert.throws(() => createMarkdownMiddleware({ vary: [name], resolve: () => null }));
  }
  const vary = ['X-Example'];
  const handler = createMarkdownHandler({ vary, load: () => '', render: x => x });
  const middleware = createMarkdownMiddleware({ resolve: () => handler }); vary.push('X-Later');
  const input = event(); input.node.res.setHeader('vary', 'Origin, origin');
  assert.equal((await run(middleware, input)).headers.get('vary'), 'Origin, Accept, X-Example');
  const headers = new Headers({ Vary: 'origin, ACCEPT, Origin' }); varyAccept(headers, ['x-test', 'X-Test']);
  assert.equal(headers.get('vary'), 'origin, ACCEPT, x-test'); varyAccept(headers, ['*']); assert.equal(headers.get('vary'), '*');
});

test('host then optional gate, request context, load once and no HTML; undefined is access', async () => {
  let loads = 0, html = 0, checks = 0, hooks = 0;
  const handler = createMarkdownHandler({ authorize: ({ event }) => { hooks++; assert.equal(event.context.user, 'alice'); },
    load: ({ event, url, access }) => { loads++; assert.equal(access, undefined); return event.context.user + url.search; }, render: x => '# ' + x });
  const middleware = createMarkdownMiddleware({ resolve: () => handler, host: (event, next) => { checks++; event.context.user = 'alice'; return next(); } });
  for (const method of ['GET', 'HEAD']) {
    const response = await run(middleware, event('text/markdown', method));
    assert.equal(response.status, 200); assert.equal(await response.text(), method === 'HEAD' ? '' : '# alice?q=ok');
    assert.equal(response.headers.get('content-type'), 'text/markdown; charset=utf-8');
  }
  const htmlHandler = createMarkdownHandler({ load: () => '', render: x => x });
  await htmlHandler(event('text/html'), () => { html++; });
  assert.deepEqual([loads, html, checks, hooks], [2, 1, 2, 2]);
});

test('host denial precedes negotiation/gates, preserves status, streams, cookies and challenge', async () => {
  let loads = 0;
  const handler = createMarkdownHandler({ load: () => { loads++; }, render: () => '' });
  for (const method of ['GET', 'HEAD']) for (const accept of ['text/html', 'text/markdown', '', ' \t ', 'broken']) {
    const middleware = createMarkdownMiddleware({ resolve: () => handler, host: () => new Response('Denied', { status: 401, headers: [
      ['Set-Cookie', 'one=1'], ['Set-Cookie', 'two=2'], ['WWW-Authenticate', 'Example realm="demo"'], ['Vary', 'Origin'],
    ] }) });
    const response = await run(middleware, event(accept, method));
    assert.equal(response.status, 401); assert.equal(response.headers.getSetCookie().length, 2);
    assert.equal(response.headers.get('www-authenticate'), 'Example realm="demo"');
    assert.equal(await response.text(), method === 'HEAD' ? '' : 'Denied');
  }
  assert.equal(loads, 0);
});

test('additional gate covers HTML too; errors and invalid host contracts fail closed', async () => {
  for (const accept of ['text/html', 'text/markdown']) for (const stage of ['host', 'authorize', 'load', 'render', 'resolve']) {
    const fail = () => { throw new Error('SECRET'); };
    const handler = createMarkdownHandler({ authorize: stage === 'authorize' ? fail : undefined, load: stage === 'load' ? fail : () => '', render: stage === 'render' ? fail : x => x });
    const middleware = createMarkdownMiddleware({ resolve: stage === 'resolve' ? fail : () => handler, host: stage === 'host' ? fail : (_event, next) => next() });
    const response = await run(middleware, event(accept));
    if (accept === 'text/html' && ['load', 'render'].includes(stage)) assert.equal(response, undefined);
    else { assert.equal(response.status, 500); assert.equal(await response.text(), 'Internal Server Error'); }
  }
  for (const host of [() => undefined, (_event, next) => { next(); return next(); }]) {
    assert.equal((await run(createMarkdownMiddleware({ resolve: () => null, host }), event())).status, 500);
  }
  for (const accept of ['text/html', 'text/markdown']) {
    const handler = createMarkdownHandler({ authorize: () => new Response('No', { status: 403 }), load: () => assert.fail(), render: () => '' });
    assert.equal((await run(createMarkdownMiddleware({ resolve: () => handler }), event(accept))).status, 403);
  }
});

test('HTML/body streams stay unread and pass-through methods/unregistered/prefetch keep host behavior', async () => {
  const input = event('text/html');
  const middleware = createMarkdownMiddleware({ resolve: () => null });
  assert.equal(await middleware(input), undefined);
  input.node.res.setHeader('vary', 'Origin'); input.node.res.setHeader('cache-control', 'public');
  const body = new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('HTML')); controller.close(); } });
  const original = new Response(body, { status: 202, headers: { 'Content-Type': 'text/html', Vary: 'X-Host' } });
  original.text = () => assert.fail('must not buffer');
  const response = { body: original }; finalizeDocumentResponse(input, response);
  assert.equal(response.body.body, original.body); assert.equal(response.body.status, 202);
  assert.equal(response.body.headers.get('vary'), 'Origin, X-Host, Accept');
  for (const mode of ['unregistered', 'method']) {
    const input = event('broken', mode === 'method' ? 'POST' : 'GET');
    if (mode === 'prefetch') input.node.req.headers.purpose = 'prefetch';
    if (mode === 'payload') input.node.req.url = '/posts/hello/_payload.json';
    let hosts = 0;
    const middleware = createMarkdownMiddleware({ resolve: () => mode === 'unregistered' ? undefined : null, host: (_event, next) => { hosts++; return next(); } });
    assert.equal(await run(middleware, input), undefined); assert.equal(hosts, 1); assert.equal(input.node.res.getHeader('vary'), undefined);
  }
});

test('prefetch cannot skip the extra gate or document policy', async () => {
  for (const header of ['purpose', 'sec-purpose', 'payload']) for (const accept of ['text/html', 'text/markdown', 'broken']) {
    const input = event(accept);
    if (header === 'payload') input.node.req.url = '/posts/hello/_payload.json';
    else input.node.req.headers[header] = 'prefetch';
    let hosts = 0, hooks = 0;
    const handler = createMarkdownHandler({ authorize: () => { hooks++; return new Response('No', { status: 403 }); }, load: () => assert.fail('prefetch load'), render: () => '' });
    const response = await run(createMarkdownMiddleware({ resolve: () => handler, host: (_event, next) => { hosts++; return next(); } }), input);
    assert.equal(response.status, 403); assert.equal(response.headers.get('vary'), 'Accept');
    assert.deepEqual([hosts, hooks], [1, 1]);
  }
});

test('committed authorization denial returning undefined never loads or renders', async () => {
  for (const state of ['end', 'headers']) for (const accept of ['text/html', 'text/markdown']) {
    const input = event(accept);
    const handler = createMarkdownHandler({ authorize: ({ event }) => {
      event.node.res.statusCode = 403;
      if (state === 'end') event.node.res.end('Denied'); else event.node.res.writeHead(403);
    }, load: () => assert.fail('protected load'), render: () => assert.fail('render') });
    assert.equal(await createMarkdownMiddleware({ resolve: () => handler })(input), undefined);
    assert.equal(input.node.res.statusCode, 403);
  }
});

test('final Vary merges Node and Web lists and wildcard from either source', async () => {
  for (const [node, web, expected] of [['Cookie, cookie', 'Origin', 'Cookie, Origin, Accept, X-Example'], ['*', 'Origin', '*'], ['Cookie', '*', '*']]) {
    const input = event(); input.node.res.setHeader('Vary', node);
    const handler = createMarkdownHandler({ vary: ['X-Example'], authorize: () => new Response('No', { status: 403, headers: { Vary: web } }), load: () => assert.fail(), render: () => '' });
    const response = await run(createMarkdownMiddleware({ resolve: () => handler }), input);
    assert.equal(response.headers.get('vary'), expected);
  }
});

test('synthesized GET/HEAD errors discard stale entity framing and cache validators', async () => {
  for (const method of ['GET', 'HEAD']) for (const stage of ['host', 'authorize', 'load', 'render']) {
    const input = event('text/markdown', method);
    const fail = () => {
      for (const [name, value] of Object.entries({ 'content-length': '999', 'content-encoding': 'gzip', 'transfer-encoding': 'chunked', etag: '"old"', 'last-modified': new Date().toUTCString(), 'content-range': 'bytes 0-1/2' })) input.node.res.setHeader(name, value);
      throw new Error('SECRET');
    };
    const handler = createMarkdownHandler({ authorize: stage === 'authorize' ? fail : undefined, load: stage === 'load' ? fail : () => '', render: stage === 'render' ? fail : x => x });
    const response = await run(createMarkdownMiddleware({ resolve: () => handler, host: stage === 'host' ? fail : (_event, next) => next() }), input);
    assert.equal(response.status, 500);
    for (const name of ['content-length', 'content-encoding', 'transfer-encoding', 'etag', 'last-modified', 'content-range']) {
      assert.equal(input.node.res.getHeader(name), undefined); assert.equal(response.headers.get(name), null);
    }
    assert.equal(await response.text(), method === 'HEAD' ? '' : 'Internal Server Error');
  }
});

test('fire-and-forget next waits for delayed denial/errors; double next runs once and fails closed', async () => {
  for (const outcome of ['deny', 'load-error']) for (const double of [false, true]) {
    let loads = 0, settled = false;
    const handler = createMarkdownHandler({ authorize: async () => {
      await new Promise(resolve => setTimeout(resolve, 5));
      settled = true;
      if (outcome === 'deny') return new Response('No', { status: 403 });
    }, load: async () => { loads++; await new Promise(resolve => setTimeout(resolve, 5)); throw new Error('SECRET'); }, render: () => assert.fail() });
    const middleware = createMarkdownMiddleware({ resolve: () => handler, host: (_event, next) => { next(); if (double) next(); } });
    const response = await run(middleware, event());
    assert.equal(response.status, double || outcome === 'load-error' ? 500 : 403);
    assert.equal(settled, true); assert.equal(loads, outcome === 'load-error' ? 1 : 0);
  }
});

test('errors preserve pre-continuation Vary after later replacement, including early wildcard', async () => {
  for (const initial of ['Cookie', '*']) {
    const input = event('text/html');
    const middleware = createMarkdownMiddleware({ resolve: () => null, host: (event, next) => {
      event.node.res.setHeader('vary', initial); next();
      event.node.res.setHeader('vary', 'Origin'); throw new Error('SECRET');
    } });
    const response = await run(middleware, input);
    assert.equal(response.status, 500);
    assert.equal(response.headers.get('vary'), initial === '*' ? '*' : 'Origin, Accept, Cookie');
  }
});

test('HEAD cancels discarded denial and downstream streams without reading', async () => {
  for (const location of ['authorize', 'downstream']) {
    let cancelled = 0;
    const stream = new ReadableStream({ cancel() { cancelled++; } });
    const original = new Response(stream, { status: 403 });
    const input = event('text/html', 'HEAD');
    const handler = createMarkdownHandler({ authorize: () => original, load: () => assert.fail(), render: () => '' });
    const middleware = createMarkdownMiddleware({ resolve: () => location === 'authorize' ? handler : null });
    const body = await middleware(input);
    const response = { body: location === 'authorize' ? body : original }; finalizeDocumentResponse(input, response);
    await Promise.resolve(); assert.equal(cancelled, 1); assert.equal(response.body.body, null);
  }
});

test('host post-policy may further deny but cannot replace selected denial with success', async () => {
  const handler = createMarkdownHandler({ authorize: () => new Response('View denied', { status: 403 }), load: () => assert.fail(), render: () => '' });
  for (const status of [200, 401]) {
    const middleware = createMarkdownMiddleware({ resolve: () => handler, host: async (_event, next) => { await next(); return new Response('Host result', { status }); } });
    assert.equal((await run(middleware, event())).status, status === 200 ? 403 : 401);
  }
});

test('unreturned native denial is observed while async host settles', async () => {
  const denial = createError({ statusCode: 403, message: 'Denied' });
  const handler = createMarkdownHandler({ authorize: () => { throw denial; }, load: () => assert.fail(), render: () => '' });
  const middleware = createMarkdownMiddleware({ resolve: () => handler, host: async (_event, next) => { next(); await new Promise(resolve => setTimeout(resolve, 10)); } });
  await assert.rejects(middleware(event()), error => error === denial);
});

test('deliberate H3 4xx reaches host error handling, arbitrary status-shaped errors remain generic', async () => {
  for (const status of [401, 403, 404]) for (const stage of ['host', 'authorize', 'load']) {
    const failure = createError({ statusCode: status, message: 'Host-owned denial' });
    const fail = () => { throw failure; };
    const handler = createMarkdownHandler({ authorize: stage === 'authorize' ? fail : undefined, load: stage === 'load' ? fail : () => assert.fail('protected load'), render: () => '' });
    const middleware = createMarkdownMiddleware({ resolve: () => handler, host: stage === 'host' ? fail : (_event, next) => next() });
    await assert.rejects(middleware(event()), error => error === failure);
  }
  const handler = createMarkdownHandler({ authorize: () => { throw { statusCode: 401, message: 'SECRET' }; }, load: () => assert.fail(), render: () => '' });
  const response = await run(createMarkdownMiddleware({ resolve: () => handler }), event());
  assert.equal(response.status, 500); assert.equal(await response.text(), 'Internal Server Error');
});
