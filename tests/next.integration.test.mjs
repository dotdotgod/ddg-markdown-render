import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const mode = process.env.NEXT_TEST_MODE === 'dev' ? 'dev' : 'start';
const app = new URL('../examples/next/', import.meta.url);
const require = createRequire(new URL('package.json', app));

test('real Next.js server (' + mode + ')', { timeout: 180_000 }, async t => {
  const testApp = await mkdtemp(new URL('../examples/.next-runtime-', import.meta.url));
  let child;
  let closed;
  let build;
  let buildClosed;
  t.after(async () => {
    try {
      for (const [process, done] of [[build, buildClosed], [child, closed]]) {
        if (!process) continue;
        process.kill('SIGTERM');
        const timer = setTimeout(() => process.kill('SIGKILL'), 5_000);
        try { await done; } finally { clearTimeout(timer); }
      }
    } finally {
      await rm(testApp, { recursive: true, force: true });
    }
  });
  await cp(app, testApp, {
    recursive: true,
    filter: source => !['node_modules', '.next'].includes(basename(source)) && !source.endsWith('.tsbuildinfo'),
  });
  await symlink(fileURLToPath(new URL('node_modules', app)), join(testApp, 'node_modules'), 'dir');
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
  if (mode === 'start') {
    await new Promise((resolve, reject) => {
      build = execFile(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
        cwd: testApp, env, timeout: 120_000, maxBuffer: 2 * 1024 * 1024, signal: t.signal,
      }, error => error ? reject(error) : resolve());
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
  child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), mode, '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd: testApp, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  closed = once(child, 'close');
  child.stdout.on('data', chunk => { logs = (logs + chunk).slice(-64_000); });
  child.stderr.on('data', chunk => { logs = (logs + chunk).slice(-64_000); });
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    if (child.exitCode !== null) throw new Error(logs);
    try {
      ready = (await fetch(base + '/api/health', { signal: AbortSignal.any([t.signal, AbortSignal.timeout(2_000)]) })).ok;
      if (ready) break;
    } catch { t.signal.throwIfAborted(); }
    await delay(250, undefined, { signal: t.signal });
  }
  assert.ok(ready, logs);
  const request = (path, accept = 'text/markdown', init = {}) => fetch(base + path, {
    ...init, headers: { Accept: accept, ...init.headers }, signal: AbortSignal.any([t.signal, AbortSignal.timeout(30_000)]),
  });
  const varies = response => (response.headers.get('vary') ?? '').toLowerCase().split(',').map(value => value.trim());

  await t.test('same URL alternates HTML and Markdown with security headers', async () => {
    for (const accept of ['text/html', 'text/markdown', 'text/html', 'text/markdown']) {
      const response = await request('/', accept);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), accept === 'text/html' ? /^text\/html/ : /^text\/markdown; charset=utf-8$/);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(response.headers.get('x-host-proxy'), 'preserved');
      assert.match(response.headers.get('cache-control'), /no-store/);
      const body = await response.text();
      if (accept === 'text/html') {
        assert.match(body, /<h1>ddg-markdown-render<\/h1>/);
        assert.ok(varies(response).includes('rsc'));
      } else {
        assert.ok(body.startsWith('# ddg\\-markdown\\-render'));
        assert.ok(varies(response).includes('accept'));
      }
    }
  });

  await t.test('agent Markdown responses preserve explicit host Vary and no-store on GET and HEAD', async () => {
    for (const path of ['/', '/posts/hello-world', '/account', '/markdown-internal/home', '/markdown-internal/posts/hello-world', '/markdown-internal/account', '/posts/missing']) {
      for (const method of ['GET', 'HEAD']) {
        const response = await request(path, 'text/markdown', {
          method, headers: { 'x-example-user': 'alice', Vary: 'X-Attacker' },
        });
        assert.equal(response.status, path.endsWith('/missing') ? 404 : 200);
        assert.ok(varies(response).includes('accept'), path);
        assert.ok(varies(response).includes('x-example'), path);
        assert.ok(!varies(response).includes('x-attacker'), path);
        assert.equal(response.headers.get('cache-control'), 'private, no-store');
        if (response.status === 200) assert.equal(response.headers.get('content-type'), 'text/markdown; charset=utf-8');
        if (method === 'HEAD') assert.equal(await response.text(), '');
        else await response.arrayBuffer();
      }
    }
    for (const path of ['/account', '/markdown-internal/account']) {
      for (const method of ['GET', 'HEAD']) {
        const denied = await request(path, 'text/markdown', {
          method, headers: { 'x-example-user': 'alice', 'x-example-view-deny': '1' },
        });
        assert.equal(denied.status, 403);
        assert.ok(varies(denied).includes('accept'));
        assert.ok(varies(denied).includes('x-example'));
        assert.equal(denied.headers.get('cache-control'), 'private, no-store');
        if (method === 'HEAD') assert.equal(await denied.text(), '');
        else assert.equal(await denied.text(), 'View access denied');
      }
    }
  });

  // Release gate: declaring handler Vary repairs Markdown only; Next still replaces HTML Vary.
  await t.test('both representations must preserve Accept and host Vary values (release gate)', async () => {
    const failures = [];
    for (const path of ['/', '/posts/hello-world', '/account']) {
      for (const accept of ['text/html', 'text/markdown']) {
        const response = await request(path, accept, { headers: { 'x-example-user': 'alice' } });
        assert.equal(response.status, 200);
        assert.match(response.headers.get('content-type'), accept === 'text/html' ? /^text\/html/ : /^text\/markdown; charset=utf-8$/);
        await response.arrayBuffer();
        if (!varies(response).includes('accept') || !varies(response).includes('x-example')) {
          failures.push(path + ' (' + accept + '): ' + response.headers.get('vary'));
        }
      }
    }
    assert.deepEqual(failures, [], 'Vary contract is blocked:\n' + failures.join('\n'));
  });

  await t.test('dynamic params, query strings, Markdown escaping and 404', async () => {
    const response = await request('/posts/hello-world?q=' + encodeURIComponent('[x](javascript:alert(1))'));
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.ok(body.includes('안녕하세요'));
    assert.ok(body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
    assert.equal((await request('/posts/missing')).status, 404);
    assert.equal((await request('/posts/missing', 'text/html')).status, 404);
  });

  await t.test('HEAD matches GET headers/status without body', async () => {
    for (const [path, accept] of [['/', 'text/markdown'], ['/', 'text/html'], ['/', ''], ['/html-only', ''], ['/posts/missing', 'text/markdown'], ['/html-only', 'text/markdown'], ['/', 'broken']]) {
      const get = await request(path, accept);
      const head = await request(path, accept, { method: 'HEAD' });
      assert.equal(head.status, get.status);
      assert.equal(head.headers.get('content-type'), get.headers.get('content-type'));
      assert.equal(head.headers.get('vary'), get.headers.get('vary'));
      assert.equal(await head.text(), '');
      await get.arrayBuffer();
    }
  });

  await t.test('registered HTML-only routes negotiate, unregistered routes and APIs pass through', async () => {
    for (const path of ['/', '/html-only']) for (const accept of ['', ' \t ']) {
      const response = await request(path, accept);
      assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /^text\/html/);
      await response.arrayBuffer();
    }
    assert.equal((await request('/html-only')).status, 406);
    assert.equal((await request('/html-only', 'text/markdown, text/html;q=0.2')).status, 200);
    assert.equal((await request('/', 'broken')).status, 400);
    assert.equal((await request('/', 'application/json')).status, 406);
    const unregistered = await request('/unregistered');
    assert.match(unregistered.headers.get('content-type'), /^text\/html/);
    assert.equal(unregistered.status, 200);
    assert.deepEqual(await (await request('/api/health')).json(), { ok: true });
    assert.match(await (await request('/robots.txt')).text(), /User-agent/);
  });

  await t.test('host authorization applies to both representations and direct internal URLs', async () => {
    for (const path of ['/account', '/markdown-internal/account']) {
      for (const accept of ['text/html', 'text/markdown', '', ' \t ']) {
        const denied = await request(path, accept, { headers: { 'x-example-view-deny': '0' } });
        assert.equal(denied.status, 401);
        assert.equal(denied.headers.get('x-host-denial'), 'preserved');
        assert.equal(denied.headers.get('www-authenticate'), 'Example realm="local-demo"');
        assert.equal(await denied.text(), 'Host access denied');
      }
    }
    for (const user of ['alice', 'bob', 'alice']) {
      for (const accept of ['text/html', 'text/markdown']) {
        const response = await request('/account', accept, { headers: { 'x-example-user': user } });
        assert.equal(response.status, 200);
        assert.match(response.headers.get('cache-control'), /no-store/);
        const body = await response.text();
        assert.ok(body.includes('Private data for ' + user));
        assert.ok(!body.includes(user === 'alice' ? 'Private data for bob' : 'Private data for alice'));
      }
    }
    const extraGate = await request('/account', 'text/markdown', { headers: { 'x-example-user': 'alice', 'x-example-view-deny': '1' } });
    assert.equal(extraGate.status, 403);
    assert.equal((await request('/markdown-internal/account', 'text/markdown', { headers: { 'x-example-user': 'alice' } })).status, 200);
    for (const headers of [{}, { 'x-example-user': 'alice', 'x-example-view-deny': '1' }]) {
      const get = await request('/account', 'text/markdown', { headers });
      const head = await request('/account', 'text/markdown', { method: 'HEAD', headers });
      assert.equal(head.status, get.status);
      for (const name of ['content-type', 'www-authenticate', 'x-host-denial', 'x-content-type-options', 'vary']) {
        assert.equal(head.headers.get(name), get.headers.get(name), name);
      }
      assert.equal(await head.text(), '');
      await get.arrayBuffer();
    }
  });

  await t.test('RSC navigation and prefetch traffic are not rewritten to Markdown', async () => {
    for (const headers of [{ RSC: '1' }, { RSC: '1', 'Next-Router-Prefetch': '1' }]) {
      const response = await request('/posts/hello-world?_rsc=integration', 'text/x-component', { headers });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /^text\/x-component/);
      assert.ok(!(await response.text()).startsWith('# '));
    }
    const prefetch = await request('/', 'text/markdown', { headers: { purpose: 'prefetch' } });
    assert.match(prefetch.headers.get('content-type'), /^text\/html/);
  });
});
