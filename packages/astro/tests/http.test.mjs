import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createMarkdownHandler, createMarkdownMiddleware, escapeMarkdownText, negotiate, varyAccept } from '../dist/index.js';

const fixtures = JSON.parse(await readFile(new URL('../../../tests/fixtures/http/accept.json', import.meta.url), 'utf8'));
for (const fixture of fixtures) test(fixture.name, () => assert.equal(negotiate(fixture.accept, fixture.hasMarkdown), fixture.expected));

test('only empty HTTP OWS defaults to HTML, not other whitespace', () => {
  for (const accept of ['\n', '\r\n', ' \t\n', '\u00a0']) assert.equal(negotiate(accept), 400);
  assert.equal(negotiate(',text/markdown'), 'markdown');
});

function context(accept = 'text/markdown', method = 'GET') {
  return { request: new Request('https://example.com/posts/hello?q=ok', { method, headers: { Accept: accept, Vary: 'X-Attacker' } }),
    url: new URL('https://example.com/posts/hello?q=ok'), params: { slug: 'hello' }, locals: {}, cookies: {} };
}
const terminal = () => new Response('<h1>HTML</h1>', { headers: { 'Content-Type': 'text/html; charset=utf-8', Vary: 'Origin' } });

test('ported pure helpers retain the Next implementation and common expectations', async () => {
  for (const file of ['negotiate.ts', 'escape.ts']) {
    assert.equal(await readFile(new URL('../src/' + file, import.meta.url), 'utf8'), await readFile(new URL('../../next/src/' + file, import.meta.url), 'utf8'));
  }
  for (const [before, expected] of [['Origin', 'Origin, Accept'], ['accept, Origin', 'accept, Origin'], ['*', '*'], ['', 'Accept']]) {
    const headers = new Headers({ Vary: before });
    varyAccept(headers); varyAccept(headers);
    assert.equal(headers.get('vary'), expected);
  }
  assert.equal(escapeMarkdownText('[x](javascript:alert(1))'), '\\[x\\]\\(javascript:alert\\(1\\)\\)');
  assert.equal(escapeMarkdownText('<script>&#65;'), '\\<script\\>\\&\\#65;');
  assert.equal(escapeMarkdownText('안녕\r\nhello'), '안녕 hello');
});

test('Vary validates at construction, snapshots declarations, merges case and respects wildcard', async () => {
  for (const field of ['Accept, X-Other', 'bad name', '', 'X-Test\n', 'X-Test\r\nInjected: yes']) {
    assert.throws(() => createMarkdownHandler({ vary: [field], load: () => '', render: data => data }), TypeError);
    assert.throws(() => createMarkdownMiddleware({ resolve: () => null, vary: [field] }), TypeError);
  }
  const declared = ['X-Example'];
  const handler = createMarkdownHandler({ vary: declared, load: () => '', render: data => data });
  const middleware = createMarkdownMiddleware({ resolve: () => handler, vary: declared });
  declared.push('X-Later');
  const response = await middleware(context(), terminal);
  assert.equal(response.headers.get('vary'), 'Accept, X-Example');
  const headers = new Headers({ Vary: 'origin, ACCEPT, Origin, accept' });
  varyAccept(headers, ['Origin', 'X-Example', 'x-example']);
  assert.equal(headers.get('vary'), 'origin, ACCEPT, X-Example');
  varyAccept(headers, ['*']); varyAccept(headers, ['X-Other']);
  assert.equal(headers.get('vary'), '*');
});

test('one selected load, trusted locals, params/query and GET/HEAD parity', async () => {
  let loads = 0, renders = 0, html = 0, hostChecks = 0;
  const handler = createMarkdownHandler({
    vary: ['X-Example'],
    authorize: ({ locals }) => ({ user: locals.user, secret: 'SECRET' }),
    load: ({ params, url, access, locals }) => { loads++; assert.equal(locals.user, 'alice'); return params.slug + url.search + access.user; },
    render: async data => { renders++; return '# ' + data; },
  });
  const middleware = createMarkdownMiddleware({ resolve: () => handler, host: (ctx, next) => { hostChecks++; ctx.locals.user = 'alice'; return next(); } });
  for (const method of ['GET', 'HEAD']) {
    const response = await middleware(context('text/markdown', method), () => { html++; return terminal(); });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/markdown; charset=utf-8');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('cdn-cache-control'), 'no-store');
    assert.equal(response.headers.get('cloudflare-cdn-cache-control'), 'no-store');
    assert.equal(await response.text(), method === 'HEAD' ? '' : '# hello?q=okalice');
  }
  assert.deepEqual([loads, renders, html, hostChecks], [2, 2, 0, 2]);
});

test('outer wrapper preserves host-only denial, multiple cookies and challenges before negotiation', async () => {
  let loads = 0, hooks = 0, html = 0;
  const handler = createMarkdownHandler({ authorize: () => { hooks++; }, load: () => { loads++; return ''; }, render: data => data });
  const middleware = createMarkdownMiddleware({ resolve: () => handler, vary: ['X-Example'], host: () => new Response('Denied', { status: 401, headers: [
    ['Set-Cookie', 'one=1; Expires=Wed, 01 Jan 2031 00:00:00 GMT'], ['Set-Cookie', 'two=2; HttpOnly'],
    ['WWW-Authenticate', 'Example realm="demo"'], ['Vary', 'Origin'], ['X-Host', 'preserved'], ['CDN-Cache-Control', 'public, max-age=999'],
  ] }) });
  for (const accept of ['text/html', 'text/markdown', '', ' \t ', 'broken', 'application/json']) {
    for (const method of ['GET', 'HEAD']) {
      const response = await middleware(context(accept, method), () => { html++; return terminal(); });
      assert.equal(response.status, 401);
      assert.equal(await response.text(), method === 'HEAD' ? '' : 'Denied');
      assert.equal(response.headers.getSetCookie().length, 2);
      assert.equal(response.headers.get('www-authenticate'), 'Example realm="demo"');
      assert.equal(response.headers.get('x-host'), 'preserved');
      assert.equal(response.headers.get('vary'), 'Origin, Accept, X-Example');
      assert.equal(response.headers.get('cdn-cache-control'), 'no-store');
    }
  }
  assert.deepEqual([loads, hooks, html], [0, 0, 0]);
});

test('view gate and loader Responses preserve status, and undefined access is allowed', async () => {
  for (const source of ['authorize', 'load']) {
    let loads = 0, renders = 0;
    const denied = () => new Response('No', { status: source === 'authorize' ? 403 : 404, headers: { Vary: '*' } });
    const handler = createMarkdownHandler({ authorize: source === 'authorize' ? denied : undefined, load: () => { loads++; return denied(); }, render: () => { renders++; return ''; } });
    const response = await handler(context());
    assert.equal(response.status, source === 'authorize' ? 403 : 404);
    assert.equal(response.headers.get('vary'), '*');
    assert.equal(await response.text(), 'No');
    assert.deepEqual([loads, renders], [source === 'authorize' ? 0 : 1, 0]);
  }
  const allowed = createMarkdownHandler({ authorize: () => undefined, load: ({ access }) => { assert.equal(access, undefined); return 'ok'; }, render: data => data });
  assert.equal(await (await allowed(context())).text(), 'ok');
});

test('registered errors fail closed and never expose exceptions', async () => {
  for (const stage of ['resolve', 'host', 'authorize', 'load', 'render']) {
    let loads = 0;
    const fail = () => { throw new Error('SECRET'); };
    const handler = createMarkdownHandler({ vary: ['X-Example'], authorize: stage === 'authorize' ? fail : undefined,
      load: () => { loads++; return stage === 'load' ? fail() : 'ok'; }, render: stage === 'render' ? fail : data => data });
    const middleware = createMarkdownMiddleware({ resolve: stage === 'resolve' ? fail : () => handler, host: stage === 'host' ? fail : (_ctx, next) => next() });
    const response = await middleware(context(), terminal);
    assert.equal(response.status, 500);
    assert.equal(await response.text(), 'Internal Server Error');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(loads, ['load', 'render'].includes(stage) ? 1 : 0);
  }
});

test('HTML streams pass through unread, preserve headers/status and strip HEAD body', async () => {
  const middleware = createMarkdownMiddleware({ resolve: () => null, vary: ['X-Example'] });
  for (const method of ['GET', 'HEAD']) {
    const original = new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('HTML')); controller.close(); } }), { status: 202, statusText: 'Accepted', headers: { Vary: 'Origin', 'Content-Type': 'text/html; charset=utf-8' } });
    original.text = () => { throw new Error('body must not be buffered'); };
    const body = original.body;
    const response = await middleware(context('text/html', method), () => original);
    assert.equal(response.status, 202);
    assert.equal(response.statusText, 'Accepted');
    assert.equal(response.headers.get('vary'), 'Origin, Accept, X-Example');
    if (method === 'GET') assert.equal(response.body, body);
    assert.equal(await response.text(), method === 'HEAD' ? '' : 'HTML');
  }
});

test('registered HTML-only errors, non-GET and unregistered routes preserve host behavior', async () => {
  const original = terminal();
  let resolutions = 0, hosts = 0;
  const middleware = createMarkdownMiddleware({ resolve: () => { resolutions++; return null; }, host: (_ctx, next) => { hosts++; return next(); } });
  for (const [accept, status] of [['text/markdown', 406], ['broken', 400]]) {
    assert.equal((await middleware(context(accept), terminal)).status, status);
  }
  assert.equal(await middleware(context('broken', 'POST'), () => original), original);
  assert.equal(resolutions, 2); assert.equal(hosts, 3);
  const unregistered = createMarkdownMiddleware({ resolve: () => undefined });
  assert.equal(await unregistered(context('broken'), () => original), original);
  assert.equal(original.headers.get('vary'), 'Origin');
});
