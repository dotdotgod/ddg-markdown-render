import assert from 'node:assert/strict';
import { request as nativeRequest } from 'node:http';
import { readFile } from 'node:fs/promises';
import { request } from './nuxt.runtime.mjs';
const fixtures = JSON.parse(await readFile(new URL('fixtures/http/accept.json', import.meta.url), 'utf8'));
function policy(response, wildcard = false) {
  const fields = response.headers.vary?.toLowerCase().split(',').map(x => x.trim());
  assert.ok(fields); assert.equal(new Set(fields).size, fields.length);
  if (wildcard) assert.deepEqual(fields, ['*']);
  else for (const field of ['accept', 'cookie', 'x-example']) assert.ok(fields.includes(field), field + ': ' + fields);
  assert.ok(!fields.includes('x-attacker'));
  for (const [name, value] of [['cache-control', 'private, no-store'], ['cdn-cache-control', 'no-store'], ['cloudflare-cdn-cache-control', 'no-store']]) assert.equal(response.headers[name], value);
}
export async function verifyHost(t, base) {
  for (const family of ['mvc', 'pages']) {
    await t.test(family + ' all 38 strict raw Accept fixtures', async nested => {
      for (const fixture of fixtures) await nested.test(fixture.name, async () => {
        const response = await request(base, '/' + family + (fixture.hasMarkdown ? '' : '/html-only'), fixture.accept);
        assert.equal(response.status, typeof fixture.expected === 'number' ? fixture.expected : 200, fixture.name); policy(response);
        if (typeof fixture.expected === 'string') assert.equal(response.headers['content-type'], 'text/' + fixture.expected + '; charset=utf-8');
        else assert.equal(response.headers['x-loads'], '0');
      });
      const duplicate = await request(base, '/' + family, 'text/html;q=0.5', { headers: { aCcEpT: 'text/markdown' } });
      assert.equal(duplicate.headers['content-type'], 'text/markdown; charset=utf-8');
    });
    await t.test(family + ' native views/layouts, query and one selected load', async () => {
      for (const accept of ['text/html', 'text/markdown']) {
        const response = await request(base, '/' + family + '?q=' + encodeURIComponent('[x](javascript:alert(1))'), accept, { headers: { Vary: 'X-Attacker' } });
        assert.equal(response.status, 200); policy(response);
        assert.equal(response.headers['x-loads'], '1'); assert.equal(response.headers['x-html-renders'], accept === 'text/html' ? '1' : '0');
        assert.equal(response.headers['x-layout-renders'], accept === 'text/html' ? '1' : '0');
        assert.ok(accept === 'text/html' ? response.body.includes('Existing host layout') : response.body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
        assert.equal(response.headers['set-cookie'].length, 2);
      }
      const dynamic = await request(base, family === 'mvc' ? '/mvc/posts/hello-world' : '/pages/hello-world');
      assert.match(dynamic.body, /hello\\-world/);
    });
    await t.test(family + ' native auth/resource/extra gates and before/after-handler filters', async () => {
      for (const path of ['/account', '/host-account']) for (const accept of ['text/html', 'text/markdown', '', ' \t ', 'broken', 'application/json']) {
        const denied = await request(base, '/' + family + path, accept); assert.equal(denied.status, 401); policy(denied);
        assert.equal(denied.headers['x-loads'], '0'); assert.equal(denied.headers['x-view-checks'], '0');
        assert.equal(denied.headers['www-authenticate'], 'Demo realm="local-demo"'); assert.equal(denied.headers['set-cookie'].length, 2);
        const forbidden = await request(base, '/' + family + path, accept, { headers: { 'x-example-user': 'bob' } });
        assert.equal(forbidden.status, 403); assert.equal(forbidden.headers['x-loads'], '0'); policy(forbidden);
      }
      for (const accept of ['text/html', 'text/markdown']) for (const query of ['resource-deny', 'before-deny', 'after-deny', 'result-deny', 'gate-deny', 'gate-throw', 'invalid']) {
        const response = await request(base, '/' + family + '/account?' + query, accept, { headers: { 'x-example-user': 'alice' } });
        assert.equal(response.status, query === 'gate-throw' ? 500 : query === 'invalid' ? 400 : 403, query); policy(response);
        assert.equal(response.headers['x-loads'], '0'); assert.equal(response.headers['x-html-renders'], '0'); assert.ok(!response.body.includes('SECRET'));
        if (query === 'gate-throw') for (const field of ['content-encoding', 'etag', 'content-range']) assert.equal(response.headers[field], undefined);
      }
    });
    await t.test(family + ' native errors, original metadata and GET/HEAD parity', async () => {
      for (const [suffix, expected] of [['', 200], ['?load-throw', 500], ['?render-throw', 500], ['?host-throw', 418], ['/missing', 404], ['?throw', 500], ['?redirect', 302], ['?host-deny', 401]]) for (const accept of ['text/html', 'text/markdown']) {
        const path = '/' + family + (family === 'mvc' && suffix === '/missing' ? '/posts/missing' : suffix);
        const get = await request(base, path, accept), head = await request(base, path, accept, { method: 'HEAD' });
        assert.equal(get.status, expected, path); assert.equal(head.status, expected); assert.equal(head.bytes, 0); policy(get); policy(head);
        for (const field of ['content-type', 'content-length', 'location', 'vary', 'cache-control', 'cdn-cache-control', 'cloudflare-cdn-cache-control', 'set-cookie', 'www-authenticate', 'x-loads', 'x-html-renders']) assert.deepEqual(head.headers[field], get.headers[field], path + ' ' + field);
        assert.ok(!get.body.includes('SECRET'));
      }
      for (const [suffix, accept, headers, expected] of [['', '', {}, 200], ['/html-only', 'text/markdown', {}, 406], ['/account', 'text/html', {}, 401], ['/account?gate-deny', 'text/markdown', { 'x-example-user': 'alice' }, 403]]) {
        const response = await request(base, '/' + family + suffix, accept, { method: 'HEAD', headers }); assert.equal(response.status, expected); assert.equal(response.bytes, 0); policy(response);
      }
    });
    await t.test(family + ' native model binding and post-handler denial counters', async () => {
      for (const accept of ['text/html', 'text/markdown']) {
        const invalid = await request(base, '/' + family + '?number=not-a-number', accept);
        assert.equal(invalid.status, 400); assert.equal(invalid.headers['x-loads'], '0');
        for (const [query, handlers] of [['before-deny', '0'], ['after-deny', '1']]) {
          const denied = await request(base, '/' + family + '?' + query, accept);
          assert.equal(denied.status, 403); assert.equal(denied.headers['x-handlers'], handlers); assert.equal(denied.headers['x-loads'], '0');
        }
      }
    });
    await t.test(family + ' concurrent request-scoped users and host-only policy', async () => {
      await Promise.all(Array.from({ length: 16 }, async (_, i) => {
        const user = i % 2 ? 'alice' : 'bob';
        const response = await request(base, '/' + family + '/account', i % 3 ? 'text/markdown' : 'text/html', { headers: { 'x-example-user': user } });
        assert.equal(response.status, user === 'alice' ? 200 : 403);
        if (user === 'alice') { assert.ok(response.body.includes('alice account')); assert.equal(response.headers['x-loads'], '1'); }
        else { assert.ok(!response.body.includes('alice account')); assert.equal(response.headers['x-loads'], '0'); }
      }));
      const response = await request(base, '/' + family + '/host-account?gate-deny', 'text/markdown', { headers: { 'x-example-user': 'alice' } });
      assert.equal(response.status, 200); assert.equal(response.headers['x-view-checks'], '0');
    });
  }
  await t.test('wildcard, unregistered/API/assets/nonread remain host-owned', async () => {
    const wildcard = await request(base, '/mvc/wildcard', 'text/html'); policy(wildcard, true);
    for (const [path, method] of [['/unregistered', 'GET'], ['/api/echo', 'GET'], ['/api/echo', 'POST'], ['/robots.txt', 'GET'], ['/mvc/account', 'POST']]) {
      const response = await request(base, path, 'broken', { method });
      assert.ok(!response.headers.vary?.toLowerCase().includes('accept'), path); assert.notEqual(response.status, 400); assert.notEqual(response.status, 406);
    }
  });
  await t.test('committed stream sends final headers and partial body before abort, never a new 500', async () => {
    const result = await new Promise((resolve, reject) => {
      const req = nativeRequest(base + '/mvc?stream', { headers: { Accept: 'text/html' }, timeout: 10000 }, response => {
        let body = ''; response.on('data', chunk => { body += chunk; });
        response.on('aborted', () => resolve({ status: response.statusCode, headers: response.headers, body }));
        response.on('error', error => { if (!response.aborted) reject(error); });
        response.on('end', () => reject(new Error('stream unexpectedly completed')));
      });
      req.on('error', reject); req.on('timeout', () => req.destroy(new Error('stream timeout'))); req.end();
    });
    assert.equal(result.status, 200); assert.equal(result.headers['content-type'], 'text/plain; charset=utf-8'); policy(result);
    assert.ok(result.body.includes('Partial stream')); assert.ok(!result.body.includes('SECRET')); assert.ok(!result.body.includes('Internal Server Error'));
  });
}
