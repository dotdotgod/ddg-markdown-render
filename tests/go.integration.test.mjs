import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { start, wire } from './go.runtime.mjs';

const go = process.env.DDG_GO ?? 'go';
const root = fileURLToPath(new URL('../', import.meta.url));
const fixtures = JSON.parse(await readFile(new URL('fixtures/http/accept.json', import.meta.url), 'utf8'));
function policy(response) {
  assert.equal(response.headers['cache-control'], 'private, no-store');
  assert.equal(response.headers['cdn-cache-control'], 'no-store');
  assert.equal(response.headers['cloudflare-cdn-cache-control'], 'no-store');
  const fields = response.headers.vary.toLowerCase().split(',').map(x => x.trim());
  assert.equal(new Set(fields).size, fields.length);
  assert.ok(fields.includes('*') || fields.includes('accept') && fields.includes('x-example') && fields.includes('cookie'));
  assert.ok(!fields.includes('x-attacker'));
}
for (const mode of ['run', 'release']) test('Go real process (' + mode + ')', { timeout: 180000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-go-http-'));
  const cleanup = [() => rm(temporary, { recursive: true, force: true })];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'GOPATH', 'GOMODCACHE', 'GOCACHE', 'GOROOT'].filter(x => process.env[x]).map(x => [x, process.env[x]]));
  env.GOWORK = 'off';
  let command = go, args = ['run', '.'];
  if (mode === 'release') {
    command = join(temporary, 'example'); args = [];
    await runOwned(go, ['build', '-trimpath', '-ldflags=-s -w', '-o', command, '.'], { cwd: join(root, 'examples/go'), env, signal: t.signal });
  }
  const base = await start({ signal: t.signal, after: stop => cleanup.push(stop) }, command, args, join(root, 'examples/go'), env);
  await t.test('all raw fixtures', async nested => {
    for (const f of fixtures) await nested.test(f.name, async () => {
      const response = await wire(base, f.hasMarkdown ? '/' : '/html-only', f.accept);
      assert.equal(response.status, typeof f.expected === 'number' ? f.expected : 200, f.name); policy(response);
      if (typeof f.expected === 'string') assert.equal(response.headers['content-type'], 'text/' + f.expected + '; charset=utf-8');
      else assert.equal(response.headers['x-loads'], '0');
    });
    const multiple = await wire(base, '/', 'text/html;q=0.5', 'GET', { aCcEpT: 'text/markdown' });
    assert.equal(multiple.headers['content-type'], 'text/markdown; charset=utf-8');
  });
  await t.test('representations, params, counters, wildcard and denial', async () => {
    for (const path of ['/', '/posts/hello-world?q=' + encodeURIComponent('[x](javascript:alert(1))'), '/account', '/host-account', '/wildcard']) for (const accept of ['text/html', 'text/markdown']) {
      const response = await wire(base, path, accept, 'GET', { 'X-Example-User': 'alice', Vary: 'X-Attacker' });
      assert.equal(response.status, 200); policy(response);
      assert.equal(response.headers['content-type'], accept + '; charset=utf-8');
      assert.equal(response.headers['x-loads'], '1'); assert.equal(response.headers['x-html-renders'], accept === 'text/html' ? '1' : '0');
      assert.equal(response.headers['set-cookie'].length, 2);
      assert.ok(accept === 'text/html' ? response.body.includes('<html>') : response.body.startsWith('# '));
      if (path.startsWith('/posts') && accept === 'text/markdown') assert.ok(response.body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
    }
    for (const path of ['/account', '/host-account']) for (const accept of ['text/html', 'text/markdown', '', ' \t ', 'broken']) {
      const denied = await wire(base, path, accept); assert.equal(denied.status, 401); policy(denied);
      assert.equal(denied.headers['x-loads'], '0'); assert.equal(denied.headers['x-view-checks'], '0'); assert.equal(denied.headers['set-cookie'].length, 3);
      assert.equal(denied.headers['www-authenticate'], 'Example realm="local-demo"');
    }
  });
  await t.test('GET HEAD all status paths, challenge, cookies and fail closed', async () => {
    for (const [path, accept, headers, expected] of [['/', 'text/html', {}, 200], ['/', 'text/markdown', {}, 200], ['/', '', {}, 200], ['/account', 'text/html', {}, 401], ['/account', 'text/markdown', { 'X-Example-User': 'alice', 'X-Example-Hook': 'deny' }, 403], ['/posts/missing', 'text/markdown', {}, 404], ['/html-only', 'text/markdown', {}, 406], ['/error', 'text/html', {}, 500], ['/panic', 'text/markdown', {}, 500], ['/host-panic', 'text/markdown', {}, 500], ['/account', 'text/html', { 'X-Example-User': 'alice', 'X-Example-Hook': 'throw' }, 500]]) {
      const get = await wire(base, path, accept, 'GET', headers), head = await wire(base, path, accept, 'HEAD', headers);
      assert.equal(get.status, expected, path); assert.equal(head.status, expected); assert.equal(head.bytes, 0); policy(head);
      for (const field of ['content-type', 'content-length', 'vary', 'cache-control', 'set-cookie', 'www-authenticate', 'x-loads', 'x-html-renders']) assert.deepEqual(head.headers[field], get.headers[field], path + ' ' + field);
      assert.ok(!get.body.includes('SECRET'));
    }
  });
  await t.test('concurrent user isolation and pass-through', async () => {
    await Promise.all(Array.from({ length: 24 }, async (_, i) => {
      const user = i % 2 ? 'alice' : 'bob', response = await wire(base, '/account', 'text/markdown', 'GET', { 'X-Example-User': user });
      assert.ok(response.body.includes(user + ' account')); assert.equal(response.headers['x-loads'], '1');
    }));
    for (const [method, path] of [['GET', '/api/echo'], ['GET', '/robots.txt'], ['GET', '/unregistered'], ['POST', '/account']]) {
      const response = await wire(base, path, 'broken', method); assert.equal(response.headers.vary, undefined); assert.notEqual(response.status, 400); assert.notEqual(response.status, 406);
    }
  });
});
