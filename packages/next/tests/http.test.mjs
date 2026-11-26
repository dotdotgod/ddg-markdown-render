import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createMarkdownHandler, escapeMarkdownText, negotiate, varyAccept } from '../dist/index.js';

const fixtures = JSON.parse(await readFile(new URL('../../../tests/fixtures/http/accept.json', import.meta.url), 'utf8'));
for (const fixture of fixtures) {
  test(fixture.name, () => assert.equal(negotiate(fixture.accept, fixture.hasMarkdown), fixture.expected));
}

test('only empty HTTP OWS defaults to HTML, not other whitespace', () => {
  for (const accept of ['\n', '\r\n', ' \t\n', '\u00a0']) assert.equal(negotiate(accept), 400);
  assert.equal(negotiate(',text/markdown'), 'markdown');
});

test('Vary preserves values, ignores case and respects wildcard', () => {
  for (const [before, expected] of [['Origin', 'Origin, Accept'], ['accept, Origin', 'accept, Origin'], ['*', '*'], ['', 'Accept']]) {
    const headers = new Headers({ Vary: before });
    varyAccept(headers);
    varyAccept(headers);
    assert.equal(headers.get('vary'), expected);
  }
});

test('host Vary fields merge without duplicates and wildcard survives', () => {
  const headers = new Headers({ Vary: 'Origin, accept' });
  varyAccept(headers, ['X-Example', 'origin', 'x-example']);
  assert.equal(headers.get('vary'), 'Origin, accept, X-Example');
  varyAccept(headers, ['*']);
  assert.equal(headers.get('vary'), '*');
  varyAccept(headers, ['X-Other']);
  assert.equal(headers.get('vary'), '*');
});

test('invalid host Vary declarations fail when constructing the handler', () => {
  for (const field of ['Accept, X-Other', 'bad name', '', 'X-Example\n', 'X-Example\r\nInjected: yes']) {
    assert.throws(() => createMarkdownHandler({ vary: [field], load: () => '', render: data => data }), TypeError);
  }
});

test('declared host Vary survives success, rejection, errors and HEAD without trusting request Vary', async () => {
  for (const status of [200, 400, 401, 404, 405, 406, 500]) {
    const fields = ['X-Example'];
    const handler = createMarkdownHandler({
      vary: fields,
      authorize: () => {
        if (status === 500) throw new Error('SECRET');
        if (status === 401) return new Response('Denied', { status, headers: { Vary: 'Origin' } });
      },
      load: () => status === 404 ? new Response('Missing', { status, headers: { Vary: '*' } }) : 'content',
      render: data => data,
    });
    fields.push('X-Later-Mutation');
    for (const method of status === 405 ? ['POST'] : ['GET', 'HEAD']) {
      const accept = status === 400 ? 'broken' : status === 406 ? 'text/html' : 'text/markdown';
      const response = await handler(new Request('https://example.com/internal', {
        method, headers: { Accept: accept, Vary: 'X-Attacker' },
      }), { params: Promise.resolve({}) });
      assert.equal(response.status, status);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('vary'), status === 404 ? '*' : status === 401 ? 'Origin, Accept, X-Example' : 'Accept, X-Example');
      if (method === 'HEAD') assert.equal(await response.text(), '');
    }
  }
});

test('authorize precedes protected load; response status, cookies and denial survive', async () => {
  let loads = 0;
  const GET = createMarkdownHandler({
    authorize: () => new Response('Denied', { status: 403, headers: { 'Set-Cookie': 'demo=1; HttpOnly', 'X-Host': 'denied' } }),
    load: () => { loads++; return 'private'; },
    render: data => data,
  });
  const response = await GET(new Request('https://example.com/internal', { headers: { Accept: 'text/markdown' } }), { params: Promise.resolve({}) });
  assert.equal(response.status, 403);
  assert.equal(await response.text(), 'Denied');
  assert.equal(response.headers.get('set-cookie'), 'demo=1; HttpOnly');
  assert.equal(response.headers.get('x-host'), 'denied');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(loads, 0);
});

test('exceptions deny without loading or exposing access context', async () => {
  let loads = 0;
  const GET = createMarkdownHandler({
    authorize: () => { throw new Error('SECRET'); },
    load: () => { loads++; return 'private'; },
    render: data => data,
  });
  const response = await GET(new Request('https://example.com/internal'), { params: Promise.resolve({}) });
  assert.equal(response.status, 500);
  assert.equal(await response.text(), 'Internal Server Error');
  assert.equal(loads, 0);
});

test('one load per response, HEAD parity, query and params propagate', async () => {
  let loads = 0;
  const GET = createMarkdownHandler({
    authorize: () => ({ user: 'alice', token: 'SECRET' }),
    load: ({ params, request, access }) => { loads++; return params.slug + new URL(request.url).search + access.user; },
    render: async data => '# ' + data,
  });
  for (const method of ['GET', 'HEAD']) {
    const response = await GET(new Request('https://example.com/internal?q=ok', { method, headers: { Accept: 'text/markdown' } }), { params: Promise.resolve({ slug: 'post' }) });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/markdown; charset=utf-8');
    assert.equal(response.headers.get('vary'), 'Accept');
    assert.equal(await response.text(), method === 'HEAD' ? '' : '# post?q=okalice');
  }
  assert.equal(loads, 2);
});

test('direct routes negotiate before load; host 404 and HEAD denial are preserved', async () => {
  let loads = 0;
  const GET = createMarkdownHandler({ load: () => { loads++; return new Response('Missing', { status: 404 }); }, render: data => data });
  for (const [accept, status] of [['text/html', 406], ['broken', 400], ['text/markdown', 404]]) {
    const response = await GET(new Request('https://example.com/internal', { method: 'HEAD', headers: { Accept: accept } }), { params: Promise.resolve({}) });
    assert.equal(response.status, status);
    assert.equal(await response.text(), '');
  }
  assert.equal(loads, 1);
});

test('inline text escaping does not reinterpret Markdown or HTML-shaped input', () => {
  assert.equal(escapeMarkdownText('[x](javascript:alert(1))'), '\\[x\\]\\(javascript:alert\\(1\\)\\)');
  assert.equal(escapeMarkdownText('<script>&#65;'), '\\<script\\>\\&\\#65;');
  assert.equal(escapeMarkdownText('안녕\r\nhello'), '안녕 hello');
  assert.equal(escapeMarkdownText('```'), ['\\`', '\\`', '\\`'].join(''));
});
