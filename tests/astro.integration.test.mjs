import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, rm, symlink, readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { request as httpRequest } from 'node:http';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const mode = process.env.ASTRO_TEST_MODE === 'dev' ? 'dev' : 'preview';
const app = new URL('../examples/astro-cloudflare/', import.meta.url);
const require = createRequire(new URL('package.json', app));
const cli = join(dirname(require.resolve('astro/package.json')), 'bin/astro.mjs');
const fixtures = JSON.parse(await readFile(new URL('fixtures/http/accept.json', import.meta.url), 'utf8'));

test('real Astro Cloudflare workerd (' + mode + ')', { timeout: 180_000 }, async t => {
  const testApp = await mkdtemp(new URL('../examples/.astro-runtime-', import.meta.url));
  let child, closed, build, buildClosed;
  t.after(async () => {
    try {
      for (const [process, done] of [[build, buildClosed], [child, closed]]) {
        if (!process) continue;
        if (process.exitCode === null && process.signalCode === null) process.kill('SIGTERM');
        const timer = setTimeout(() => process.kill('SIGKILL'), 5_000);
        try { await done; } finally { clearTimeout(timer); }
      }
    } finally {
      await rm(testApp, { recursive: true, force: true });
    }
  });
  await cp(app, testApp, {
    recursive: true,
    filter: source => !['node_modules', 'dist', '.astro', '.wrangler'].includes(basename(source))
      && !basename(source).startsWith('.env') && !basename(source).startsWith('.dev.vars'),
  });
  await symlink(fileURLToPath(new URL('node_modules', app)), join(testApp, 'node_modules'), 'dir');
  // Do not pass account credentials, debug env dumps or agent auto-backgrounding to local servers.
  const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'SYSTEMROOT'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
  Object.assign(env, { ASTRO_TELEMETRY_DISABLED: '1', WRANGLER_SEND_METRICS: 'false', CI: '1' });
  if (mode === 'preview') {
    await new Promise((resolve, reject) => {
      build = execFile(process.execPath, [cli, 'build'], { cwd: testApp, env, timeout: 120_000, maxBuffer: 2 * 1024 * 1024, signal: t.signal }, error => error ? reject(error) : resolve());
      buildClosed = new Promise(resolve => build.once('close', resolve));
    });
    await buildClosed;
    t.diagnostic('Production build completed in isolated test app');
  }
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const base = 'http://127.0.0.1:' + port;
  let logs = '';
  t.signal.throwIfAborted();
  child = spawn(process.execPath, [cli, mode, '--host', '127.0.0.1', '--port', String(port)], { cwd: testApp, env, stdio: ['ignore', 'pipe', 'pipe'] });
  closed = new Promise(resolve => { child.once('close', resolve); });
  let spawnError;
  child.once('error', error => { spawnError = error; });
  child.stdout.on('data', chunk => { logs = (logs + chunk).slice(-64_000); });
  child.stderr.on('data', chunk => { logs = (logs + chunk).slice(-64_000); });
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    t.signal.throwIfAborted();
    if (spawnError) throw spawnError;
    if (child.exitCode !== null) throw new Error(logs);
    try { ready = (await fetch(base + '/api/health', { signal: AbortSignal.any([t.signal, AbortSignal.timeout(2_000)]) })).ok; }
    catch { t.signal.throwIfAborted(); }
    if (ready) break;
    await delay(250, undefined, { signal: t.signal });
  }
  assert.ok(ready, logs);
  const request = (path, accept = 'text/markdown', init = {}) => fetch(base + path, {
    ...init, headers: { ...(accept === null ? {} : { Accept: accept }), ...init.headers },
    signal: AbortSignal.any([t.signal, AbortSignal.timeout(20_000)]),
  });
  // Send empty and missing Accept distinctly; Miniflare may still discard empty values upstream.
  const fixtureRequest = (path, accept) => new Promise((resolve, reject) => {
    const req = httpRequest(base + path, { headers: accept === null ? {} : { Accept: accept }, signal: t.signal }, incoming => {
      const chunks = [];
      incoming.on('data', chunk => chunks.push(chunk));
      incoming.on('error', reject);
      incoming.on('end', () => resolve(new Response(Buffer.concat(chunks), { status: incoming.statusCode, headers: incoming.headers })));
    });
    req.on('error', reject); req.end();
  });
  function headers(response, wildcard = false) {
    const vary = (response.headers.get('vary') ?? '').toLowerCase().split(',').map(value => value.trim());
    assert.equal(new Set(vary).size, vary.length, 'Vary fields must not repeat');
    if (wildcard) assert.deepEqual(vary, ['*']);
    else { assert.ok(vary.includes('accept')); assert.ok(vary.includes('x-example')); }
    assert.ok(!vary.includes('x-attacker'));
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('cdn-cache-control'), 'no-store');
    assert.equal(response.headers.get('cloudflare-cdn-cache-control'), 'no-store');
  }

  await t.test('both representations preserve final Vary, host security headers, cookies and one load', async () => {
    for (const path of ['/', '/posts/hello-world?q=ok', '/account', '/host-account', '/wildcard']) {
      for (const accept of ['text/html', 'text/markdown', 'text/html', 'text/markdown']) {
        const response = await request(path, accept, { headers: { 'x-example-user': 'alice', Vary: 'X-Attacker' } });
        assert.equal(response.status, 200, path);
        if (path === '/') t.diagnostic(mode + ' / Accept: ' + accept + ' -> ' + response.status + '; Content-Type: ' + response.headers.get('content-type') + '; Vary: ' + response.headers.get('vary'));
        headers(response, path === '/wildcard');
        assert.match(response.headers.get('content-type'), accept === 'text/html' ? /^text\/html; charset=utf-8$/i : /^text\/markdown; charset=utf-8$/);
        assert.equal(response.headers.get('x-host-middleware'), 'preserved');
        assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
        assert.ok(response.headers.getSetCookie().some(value => value.startsWith('astro-demo=1;')));
        assert.equal(response.headers.get('x-loads'), '1');
        assert.equal(response.headers.get('x-html-renders'), accept === 'text/html' ? '1' : '0');
        assert.equal(response.headers.get('x-host-checks'), path.includes('account') ? '1' : '0');
        const body = await response.text();
        assert.ok(!body.includes('SECRET'));
        assert.ok(accept === 'text/html' ? body.includes('<html') : body.startsWith('# '));
      }
    }
  });

  await t.test('portable Accept fixtures run through public HTTP, with available HTML-only views', async fixtureTests => {
    for (const fixture of fixtures) {
      await fixtureTests.test(fixture.name, async () => {
        const response = await fixtureRequest(fixture.hasMarkdown ? '/' : '/html-only', fixture.accept);
        assert.equal(response.status, typeof fixture.expected === 'number' ? fixture.expected : 200, fixture.name);
        headers(response);
        if (typeof fixture.expected === 'string') assert.match(response.headers.get('content-type'), new RegExp('^text/' + fixture.expected));
        else assert.equal(response.headers.get('x-loads'), '0');
        await response.arrayBuffer();
      });
    }
  });

  await t.test('dynamic params/query escaping, missing content and no internal endpoint', async () => {
    const input = '[x](javascript:alert(1))';
    const response = await request('/posts/hello-world?q=' + encodeURIComponent(input));
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
    for (const accept of ['text/html', 'text/markdown']) {
      const missing = await request('/posts/missing', accept);
      assert.equal(missing.status, 404); headers(missing);
      assert.equal(await missing.text(), 'Missing post');
    }
    assert.equal((await request('/markdown-internal/account')).status, 404);
  });

  await t.test('host-only and additional authorization stop protected loads and retain denial cookies', async () => {
    for (const path of ['/account', '/host-account']) {
      for (const accept of ['text/html', 'text/markdown', 'broken', 'application/json']) {
        const response = await request(path, accept, { headers: { 'x-internal-user': 'alice', 'x-auth-context': 'alice' } });
        assert.equal(response.status, 401); headers(response);
        assert.equal(response.headers.get('www-authenticate'), 'Example realm="local-demo"');
        assert.equal(response.headers.get('x-host-denial'), 'preserved');
        assert.ok(response.headers.get('vary').toLowerCase().split(',').map(value => value.trim()).includes('origin'));
        const cookies = response.headers.getSetCookie();
        assert.equal(cookies.length, 3);
        assert.ok(cookies.some(cookie => cookie.startsWith('denial-one=')));
        assert.ok(cookies.some(cookie => cookie.includes('Expires=Wed, 01 Jan 2031')));
        assert.equal(response.headers.get('x-loads'), '0');
        assert.equal(response.headers.get('x-html-renders'), '0');
        assert.equal(response.headers.get('x-view-checks'), '0');
        assert.equal(await response.text(), 'Host access denied');
      }
    }
    for (const accept of ['text/html', 'text/markdown']) {
      const response = await request('/account', accept, { headers: { 'x-example-user': 'alice', 'x-example-view-deny': '1' } });
      assert.equal(response.status, 403); headers(response);
      assert.equal(response.headers.get('x-loads'), '0');
      assert.equal(await response.text(), 'View access denied');
      const hostOnly = await request('/host-account', accept, { headers: { 'x-example-user': 'alice', 'x-example-view-deny': '1' } });
      assert.equal(hostOnly.status, 200); assert.equal(hostOnly.headers.get('x-view-checks'), '0');
      await hostOnly.arrayBuffer();
    }
  });

  await t.test('authorization and loading exceptions fail closed with generic output', async () => {
    for (const accept of ['text/html', 'text/markdown']) {
      for (const [path, extra, loads] of [
        ['/account', { 'x-example-auth-throw': '1' }, '0'],
        ['/account', { 'x-example-view-throw': '1' }, '0'],
        ['/error', {}, '0'],
      ]) {
        const response = await request(path, accept, { headers: { 'x-example-user': 'alice', ...extra } });
        assert.equal(response.status, 500); headers(response);
        assert.equal(response.headers.get('x-loads'), loads);
        assert.equal(await response.text(), 'Internal Server Error');
      }
    }
  });

  await t.test('GET/HEAD status, representation headers, cookies and denial parity', async () => {
    for (const accept of ['text/html', 'text/markdown', '', 'broken', 'application/json']) {
      for (const [path, extra] of [['/', {}], ['/posts/missing', {}], ['/html-only', {}], ['/account', {}], ['/account', { 'x-example-user': 'alice', 'x-example-view-deny': '1' }], ['/error', {}]]) {
        const get = await request(path, accept, { headers: extra });
        const head = await request(path, accept, { method: 'HEAD', headers: extra });
        assert.equal(head.status, get.status, path + ' ' + accept);
        for (const name of ['content-type', 'vary', 'cache-control', 'cdn-cache-control', 'cloudflare-cdn-cache-control', 'www-authenticate']) assert.equal(head.headers.get(name), get.headers.get(name), path + ' ' + accept + ' ' + name);
        assert.deepEqual(head.headers.getSetCookie(), get.headers.getSetCookie());
        for (const name of ['x-loads', 'x-html-renders', 'x-host-checks', 'x-view-checks']) assert.equal(head.headers.get(name), get.headers.get(name), path + ' ' + accept + ' ' + name);
        if (head.status === 401 || head.status === 403) assert.equal(head.headers.get('x-loads'), '0');
        if (head.status === 401) {
          assert.equal(head.headers.get('x-html-renders'), '0');
          assert.equal(head.headers.get('x-view-checks'), '0');
          assert.ok(head.headers.get('vary').toLowerCase().split(',').map(value => value.trim()).includes('origin'));
        }
        assert.equal(await head.text(), ''); headers(head);
        await get.arrayBuffer();
      }
    }
  });

  await t.test('per-user locals do not leak across alternating or concurrent representations', async () => {
    await Promise.all(Array.from({ length: 16 }, async (_, index) => {
      const user = index % 2 ? 'alice' : 'bob';
      const accept = index % 3 ? 'text/markdown' : 'text/html';
      const response = await request('/account', accept, { headers: { 'x-example-user': user, 'x-internal-user': user === 'alice' ? 'bob' : 'alice' } });
      assert.equal(response.status, 200); headers(response);
      const body = await response.text();
      assert.ok(body.includes('Private for ' + user));
      assert.ok(!body.includes(user === 'alice' ? 'bob' : 'alice'));
      assert.equal(response.headers.get('x-loads'), '1');
      assert.equal(response.headers.get('x-host-checks'), '1');
    }));
    assert.equal((await request('/account')).status, 401);
  });

  await t.test('unregistered pages, APIs, assets and non-read methods retain host behavior', async () => {
    for (const path of ['/unregistered', '/api/health', '/robots.txt']) {
      const response = await request(path, 'broken');
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('x-loads'), null);
      assert.equal(response.headers.get('x-host-middleware'), null);
      assert.ok(!(response.headers.get('vary') ?? '').toLowerCase().includes('accept'));
      await response.arrayBuffer();
    }
    const post = await request('/api/echo', 'broken', { method: 'POST' });
    assert.equal(post.status, 202); assert.equal(await post.text(), 'Host POST');
    const documentPost = await request('/html-only', 'broken', { method: 'POST' });
    assert.notEqual(documentPost.status, 400); assert.notEqual(documentPost.status, 406);
    assert.equal(documentPost.headers.get('x-loads'), null);
    await documentPost.arrayBuffer();
  });
});
