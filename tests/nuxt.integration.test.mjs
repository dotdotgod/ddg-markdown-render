import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, symlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { documentHeaders, request, safeEnv, startNuxt } from './nuxt.runtime.mjs';
import { runOwned } from './nuxt.process.mjs';
const mode = process.env.NUXT_TEST_MODE === 'dev' ? 'dev' : 'production';
const app = new URL('../examples/nuxt/', import.meta.url);
const require = createRequire(new URL('package.json', app));
const cli = join(dirname(require.resolve('nuxt/package.json')), 'bin/nuxt.mjs');
const fixtures = JSON.parse(await readFile(new URL('fixtures/http/accept.json', import.meta.url), 'utf8'));

test('real Nuxt Node SSR (' + mode + ')', { timeout: 240000 }, async t => {
  const cleanup = [];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const temporary = await mkdtemp(new URL('../examples/.nuxt-runtime-', import.meta.url));
  cleanup.push(() => rm(temporary, { recursive: true, force: true }));
  await cp(app, temporary, { recursive: true, filter: source => !['node_modules', '.nuxt', '.output'].includes(basename(source)) && !basename(source).startsWith('.env') });
  await symlink(fileURLToPath(new URL('node_modules', app)), join(temporary, 'node_modules'), 'dir');
  if (mode === 'production') await runOwned(process.execPath, [cli, 'build'], { cwd: temporary, env: safeEnv(), timeout: 150000, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  const base = await startNuxt(t, temporary, mode, cli, cleanup);

  await t.test('same URL, final SSR replacement, identity, cookies and one load', async () => {
    for (const path of ['/', '/posts/hello-world?q=ok', '/account', '/host-account', '/wildcard', '/early-wildcard']) for (const accept of ['text/html', 'text/markdown']) {
      const response = await request(base, path, accept, { headers: { 'x-example-user': 'alice', Vary: 'X-Attacker' } });
      assert.equal(response.status, 200, path); documentHeaders(response, path === '/wildcard' || path === '/early-wildcard');
      assert.equal(response.headers['content-type'], accept + '; charset=utf-8');
      assert.equal(response.headers['x-loads'], '1'); assert.equal(response.headers['x-html-renders'], accept === 'text/html' ? '1' : '0');
      assert.equal(response.headers['x-host-checks'], path.includes('account') ? '1' : '0');
      assert.ok(response.headers['set-cookie'].some(x => x.startsWith('nuxt-demo=1;')));
      assert.ok(response.headers['set-cookie'].some(x => x.startsWith('nuxt-second=2; Expires=Wed,')));
      assert.equal(response.headers['x-content-type-options'], 'nosniff');
      assert.ok(accept === 'text/html' ? response.body.includes('<html') && response.body.includes('__NUXT_DATA__') : response.body.startsWith('# '));
      assert.ok(!response.body.includes('SECRET'));
    }
  });
  await t.test('all common Accept fixtures through raw HTTP plus duplicate fields', async nested => {
    for (const fixture of fixtures) await nested.test(fixture.name, async () => {
      const response = await request(base, fixture.hasMarkdown ? '/' : '/html-only', fixture.accept);
      assert.equal(response.status, typeof fixture.expected === 'number' ? fixture.expected : 200); documentHeaders(response);
      if (typeof fixture.expected === 'string') assert.equal(response.headers['content-type'], 'text/' + fixture.expected + '; charset=utf-8');
      else assert.equal(response.headers['x-loads'], '0');
    });
    const response = await request(base, '/', 'text/html;q=0.5', { headers: { aCcEpT: 'text/markdown' } });
    assert.equal(response.headers['content-type'], 'text/markdown; charset=utf-8');
    const emptyMember = await request(base, '/', '', { headers: { aCcEpT: 'text/markdown' } });
    assert.equal(emptyMember.status, 200);
    assert.equal(emptyMember.headers['content-type'], 'text/markdown; charset=utf-8');
  });
  await t.test('host and resource denial, extra gate, prefetch and generic errors', async () => {
    for (const path of ['/account', '/host-account']) for (const accept of ['text/html', 'text/markdown', 'broken', 'application/json']) {
      const denied = await request(base, path, accept); assert.equal(denied.status, 401); documentHeaders(denied);
      assert.equal(denied.headers['x-loads'], '0'); assert.equal(denied.headers['x-view-hooks'], '0');
      assert.equal(denied.headers['www-authenticate'], 'Example realm="demo"');
      assert.ok(denied.headers['set-cookie'].some(x => x.startsWith('denied=1;')));
      assert.ok(denied.headers['set-cookie'].some(x => x.startsWith('challenge=1;')));
      const resource = await request(base, path, accept, { headers: { 'x-example-user': 'alice', 'x-example-resource': 'deny' } });
      assert.equal(resource.status, 403); assert.equal(resource.headers['x-loads'], '0'); documentHeaders(resource);
    }
    for (const accept of ['text/html', 'text/markdown']) for (const purpose of [undefined, 'prefetch']) for (const hook of ['deny', 'throw']) {
      const response = await request(base, '/account', accept, { headers: { 'x-example-user': 'alice', 'x-example-hook': hook, ...(purpose ? { Purpose: purpose } : {}) } });
      assert.equal(response.status, hook === 'deny' ? 403 : 500); documentHeaders(response);
      assert.equal(response.headers['x-loads'], '0'); assert.equal(response.headers['x-html-renders'], '0'); assert.equal(response.headers['x-view-hooks'], '1');
      assert.ok(!response.body.includes('SECRET')); assert.equal(response.headers['content-encoding'], undefined); assert.equal(response.headers.etag, undefined);
      if (hook === 'throw') assert.equal(response.body, 'Internal Server Error');
    }
    const prefetch = await request(base, '/account', 'text/markdown', { headers: { 'x-example-user': 'alice', Purpose: 'prefetch' } });
    assert.equal(prefetch.headers['content-type'], 'text/html; charset=utf-8'); assert.equal(prefetch.headers['x-view-hooks'], '1'); documentHeaders(prefetch);
  });
  await t.test('host-owned thrown 4xx and direct-send error chain preserve denial semantics', async () => {
    for (const accept of ['text/html', 'text/markdown']) for (const method of ['GET', 'HEAD']) {
      for (const stage of ['host', 'gate', 'framework']) for (const status of stage === 'framework' ? [404] : [401, 403, 404]) {
        const headers = { 'x-example-user': 'alice', ...(stage === 'host' ? { 'x-example-host-error': String(status) } : stage === 'gate' ? { 'x-example-hook': 'throw-' + status } : {}) };
        const response = await request(base, stage === 'framework' ? '/framework-missing' : '/account', accept, { method, headers });
        assert.equal(response.status, status); documentHeaders(response);
        assert.equal(response.headers['content-type'], 'text/plain; charset=utf-8');
        assert.equal(response.headers['x-loads'], stage === 'framework' && accept === 'text/markdown' ? '1' : '0');
        assert.equal(response.headers['x-html-renders'], '0');
        assert.ok(response.headers['set-cookie'].some(x => x.startsWith('host-error=1;')));
        assert.ok(response.headers['set-cookie'].some(x => x.startsWith('host-challenge=2; Expires=Wed,')));
        if (status === 401) assert.equal(response.headers['www-authenticate'], 'Example realm="host-error"');
        assert.equal(response.body, method === 'HEAD' ? '' : 'Host error: ' + (stage === 'host' ? 'Host policy denied' : stage === 'gate' ? 'View policy denied' : 'Framework missing'));
      }
    }
  });
  await t.test('params/query, 404 and loader errors are explicit', async () => {
    const response = await request(base, '/posts/hello-world?q=' + encodeURIComponent('[x](javascript:alert(1))'));
    assert.ok(response.body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
    for (const accept of ['text/html', 'text/markdown']) for (const [path, status] of [['/posts/missing', 404], ['/error', 500], ['/framework-error', 500]]) {
      const response = await request(base, path, accept); assert.equal(response.status, status); documentHeaders(response); assert.ok(!response.body.includes('SECRET'));
    }
  });
  await t.test('HEAD matches GET metadata/status/counters and sends zero bytes', async () => {
    const cases = [['/', 'text/html', {}], ['/', 'text/markdown', {}], ['/', '', {}], ['/html-only', 'text/markdown', {}], ['/account', 'text/html', {}],
      ['/account', 'text/markdown', { 'x-example-user': 'alice', 'x-example-hook': 'deny' }], ['/account', 'text/html', { 'x-example-user': 'alice', 'x-example-hook': 'throw' }],
      ['/posts/missing', 'text/html', {}], ['/posts/missing', 'text/markdown', {}], ['/error', 'text/html', {}], ['/error', 'text/markdown', {}], ['/framework-error', 'text/html', {}], ['/framework-error', 'text/markdown', {}]];
    for (const [path, accept, headers] of cases) {
      const get = await request(base, path, accept, { headers }); const head = await request(base, path, accept, { method: 'HEAD', headers });
      assert.equal(head.status, get.status, path); assert.equal(head.bytes, 0); documentHeaders(head);
      for (const key of ['content-type', 'vary', 'cache-control', 'cdn-cache-control', 'cloudflare-cdn-cache-control', 'www-authenticate', 'set-cookie', 'x-loads', 'x-html-renders', 'x-host-checks', 'x-view-hooks']) assert.deepEqual(head.headers[key], get.headers[key], path + ' ' + key);
    }
  });
  await t.test('concurrent users never share identity or request counts', async () => {
    await Promise.all(Array.from({ length: 16 }, async (_, i) => {
      const user = i % 2 ? 'alice' : 'bob'; const response = await request(base, '/account', i % 3 ? 'text/markdown' : 'text/html', { headers: { 'x-example-user': user } });
      assert.equal(response.status, 200); assert.ok(response.body.includes(user + ' account')); assert.ok(!response.body.includes((user === 'alice' ? 'bob' : 'alice') + ' account')); assert.equal(response.headers['x-loads'], '1');
    }));
  });
  await t.test('unregistered/API/asset/method/payload do not negotiate', async () => {
    for (const [path, method] of [['/unregistered', 'GET'], ['/api/echo', 'GET'], ['/api/host-error', 'GET'], ['/api/echo', 'POST'], ['/robots.txt', 'GET'], ['/', 'POST']]) {
      const response = await request(base, path, 'broken', { method });
      assert.ok(!response.headers.vary?.toLowerCase().includes('accept'), path); assert.notEqual(response.status, 400); assert.notEqual(response.status, 406);
    }
    const response = await request(base, '/_payload.json', 'broken'); assert.ok(!response.headers.vary?.toLowerCase().includes('accept'));
    const html = await request(base, '/', 'text/html');
    const script = /<script[^>]*\bsrc="([^"#]+)"/.exec(html.body)?.[1];
    assert.ok(script, 'HTML must include a hydration script');
    const asset = await request(base, script, 'text/markdown');
    assert.equal(asset.status, 200); assert.ok(!asset.headers.vary?.toLowerCase().includes('accept'));
  });
});
