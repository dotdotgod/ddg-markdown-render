import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { join } from 'node:path';
import { wire, rawHead } from './laravel.runtime.mjs';
const fixtures = JSON.parse(await readFile(new URL('fixtures/http/accept.json', import.meta.url), 'utf8'));
function policy(r, wildcard = false) {
  const fields = r.headers.vary.toLowerCase().split(',').map(s => s.trim());
  assert.equal(new Set(fields).size, fields.length);
  assert.deepEqual(fields.sort(), wildcard ? ['*'] : ['accept', 'cookie', 'origin', 'x-example']);
  assert.deepEqual(r.headers['cache-control'].split(',').map(s => s.trim()).sort(), ['no-store', 'private']);
  assert.equal(r.headers['cdn-cache-control'], 'no-store'); assert.equal(r.headers['cloudflare-cdn-cache-control'], 'no-store');
  assert.equal(r.headers['x-content-type-options'], 'nosniff'); assert.ok(!r.body.includes('SECRET'));
}
function validateCookies(r) {
  for (const cookie of r.headers['set-cookie'] ?? []) {
    assert.match(cookie, /^(host-one|host-two|example|example-second)=[12];/); assert.ok(cookie.includes('; path=/;'));
    assert.ok(cookie.includes('httponly') && cookie.includes('samesite=lax'));
    const expires = /expires=([^;]+)/.exec(cookie), age = /Max-Age=(\d+)/.exec(cookie);
    if (expires) { assert.equal(expires[1], 'Wed, 01 Jan 2031 00:00:00 GMT'); assert.ok(age); assert.ok(Math.abs(Number(age[1]) - (Date.parse(expires[1]) - Date.parse(r.headers.date)) / 1000) <= 2); }
  }
}
export async function verify(t, base, app) {
  await t.test('all38 strict raw Accept fixtures and repeated lines', async nested => {
    for (const f of fixtures) await nested.test(f.name, async () => {
      const r = await wire(base, f.hasMarkdown ? '/' : '/html-only', f.accept); policy(r);
      assert.equal(r.status, typeof f.expected === 'number' ? f.expected : 200, f.name);
      if (typeof f.expected === 'string') assert.equal(r.headers['content-type'], 'text/' + f.expected + '; charset=utf-8');
      else { assert.equal(r.headers['x-loads'], '0'); assert.equal(r.headers['x-html'], '0'); assert.equal(r.headers['content-type'], 'text/plain; charset=utf-8'); }
    });
    const r = await wire(base, '/', 'text/html;q=0.5', 'GET', { aCcEpT: 'text/markdown' }); assert.equal(r.status, 200); policy(r); assert.equal(r.headers['x-loads'], '1'); assert.equal(r.headers['x-html'], '0'); assert.equal(r.headers['content-type'], 'text/markdown; charset=utf-8');
  });
  await t.test('same URL shared data, native Blade layout, query/binding and wildcard', async () => {
    for (const path of ['/', '/account', '/host-account', '/posts/alice-post', '/wildcard']) for (const accept of ['text/html', 'text/markdown']) {
      const r = await wire(base, path + '?q=' + encodeURIComponent('[x](javascript:alert(1)) 한글é'), accept, 'GET', { 'x-example-user': 'alice', Vary: 'X-Attacker' });
      assert.equal(r.status, 200); policy(r, path === '/wildcard'); assert.equal(r.headers['x-loads'], '1'); assert.equal(r.headers['x-html'], accept === 'text/html' ? '1' : '0'); assert.equal(r.headers['x-layout'], accept === 'text/html' ? '1' : '0');
      assert.ok(r.body.includes('한글é')); assert.ok(accept === 'text/html' ? r.body.includes('Existing host layout') : r.body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
      assert.equal(r.headers['set-cookie'].length, 2); validateCookies(r);
      if (path.startsWith('/posts')) { assert.equal(r.headers['x-bindings'], '1'); assert.ok(r.body.includes(accept === 'text/html' ? 'alice-post' : 'alice\\-post')); }
    }
  });
  await t.test('native auth/can/controller/binding before load, additional restrictive gates', async () => {
    for (const accept of ['text/html', 'text/markdown', 'broken', '', ' \t ']) for (const method of ['GET', 'HEAD']) {
      for (const [user, status] of [[undefined, 401], ['bob', 403]]) {
        const r = await wire(base, '/account', accept, method, user ? { 'x-example-user': user } : {}); assert.equal(r.status, status); policy(r); assert.equal(r.headers['x-loads'], '0'); assert.equal(r.headers['x-html'], '0'); assert.equal(r.headers['www-authenticate'], 'Example realm="host"'); assert.equal(r.headers['set-cookie'].length, 4);
      }
    }
    for (const accept of ['text/html', 'text/markdown', 'broken']) for (const [path, status] of [['/account?gate-deny=1', 403], ['/account?gate-throw=1', 500], ['/posts/missing', 404], ['/posts/bob-post', 403], ['/controller-deny', 403]]) {
      const r = await wire(base, path, accept, 'GET', { 'x-example-user': 'alice' }); assert.equal(r.status, status); policy(r); assert.equal(r.headers['x-loads'], '0');
    }
    const r = await wire(base, '/host-account?gate-deny=1', 'text/markdown', 'GET', { 'x-example-user': 'alice' }); assert.equal(r.status, 200); assert.equal(r.headers['x-gates'], '0');
  });
  await t.test('GET/HEAD all statuses, global unmatched denials and native redirects', async () => {
    for (const [path, accept, headers, status] of [['/', 'text/html', {}, 200], ['/', 'text/markdown', {}, 200], ['/', '', {}, 200], ['/html-only', 'text/markdown', {}, 406], ['/account', 'broken', {}, 401], ['/account?gate-deny=1', 'text/markdown', { 'x-example-user': 'alice' }, 403], ['/posts/missing', 'text/markdown', { 'x-example-user': 'alice' }, 404], ['/global-deny', 'broken', {}, 401], ['/global-error', 'text/html', {}, 418], ['/host-error', 'text/html', {}, 418], ['/error', 'text/html', {}, 500], ['/?load-error=1', 'text/markdown', {}, 500], ['/?render-error=1', 'text/markdown', {}, 500], ['/account', 'text/markdown', { 'x-host-login': 'redirect' }, 302]]) {
      const a = await wire(base, path, accept, 'GET', headers), b = await wire(base, path, accept, 'HEAD', headers); assert.equal(a.status, status, path); assert.equal(b.status, status); policy(a); policy(b); assert.equal(b.bytes, 0);
      for (const key of ['vary', 'content-type', 'content-length', 'cache-control', 'www-authenticate', 'location', 'x-loads', 'x-html']) assert.deepEqual(b.headers[key], a.headers[key], path + ':' + key);
      // Symfony derives Max-Age from fixed Expires at serialization time. Compare all other bytes and bound clock drift.
      const ac = a.headers['set-cookie'] ?? [], bc = b.headers['set-cookie'] ?? []; assert.equal(ac.length, bc.length);
      ac.forEach((cookie, i) => assert.equal(bc[i].replace(/; Max-Age=\d+/, ''), cookie.replace(/; Max-Age=\d+/, '')));
      validateCookies(a); validateCookies(b);
      if (status === 302) { assert.equal(new URL(a.headers.location, base).pathname, '/existing-login'); assert.equal(a.headers['x-loads'], '0'); }
    }
    for (const [path, accept] of [['/', 'text/html'], ['/', ''], ['/account', 'broken'], ['/global-deny', 'text/html'], ['/error', 'text/html'], ['/stream', 'text/html'], ['/file', 'text/plain']]) await rawHead(base, path, accept);
  });
  await t.test('stream/file identity and incremental delivery, native HEAD never invokes callback', async () => {
    let before = ''; try { before = await readFile(join(app, 'storage/stream-runs.log'), 'utf8'); } catch {}
    const chunks = await new Promise((resolve, reject) => { const times = []; const req = request(base + '/stream', { headers: { Accept: 'text/html' } }, res => { policy({ headers: res.headers, body: '' }); res.on('data', b => times.push({ at: Date.now(), body: b.toString() })); res.on('error', reject); res.on('end', () => resolve(times)); }); req.on('error', reject); req.end(); });
    assert.equal(chunks.map(x => x.body).join(''), 'onetwo'); assert.ok(chunks.length >= 2); assert.ok(chunks.at(-1).at - chunks[0].at >= 200, JSON.stringify(chunks));
    const after = await readFile(join(app, 'storage/stream-runs.log'), 'utf8'); assert.equal(after, before + 'run\n');
    const head = await wire(base, '/stream', 'text/html', 'HEAD'); assert.equal(head.bytes, 0); assert.equal(await readFile(join(app, 'storage/stream-runs.log'), 'utf8'), after);
    const failed = await wire(base, '/stream-error', 'text/plain'); assert.equal(failed.status, 200); policy(failed); assert.ok(failed.body.startsWith('Partial native stream')); assert.ok(!failed.body.includes('Internal Server Error'));
    const file = await wire(base, '/file', 'text/plain'); assert.equal(file.body, 'file fixture 한글é\n'); policy(file); if (file.headers['content-length'] !== undefined) assert.equal(Number(file.headers['content-length']), Buffer.byteLength(file.body)); const fileHead = await wire(base, '/file', 'text/plain', 'HEAD'); assert.equal(fileHead.bytes, 0); assert.equal(fileHead.headers['content-length'], file.headers['content-length']);
  });
  await t.test('concurrent/reused users, unregistered/API/assets/nonread native behavior', async () => {
    await Promise.all(Array.from({ length: 16 }, async (_, i) => { const user = i % 2 ? 'alice' : 'bob'; const r = await wire(base, '/account', i % 3 ? 'text/html' : 'text/markdown', 'GET', { 'x-example-user': user }); assert.equal(r.status, user === 'alice' ? 200 : 403); assert.equal(r.headers['x-loads'], user === 'alice' ? '1' : '0'); if (user === 'alice') assert.ok(r.body.includes('alice document')); else assert.ok(!r.body.includes('alice document')); }));
    for (const [path, method] of [['/unregistered', 'GET'], ['/api/echo', 'GET'], ['/api/echo', 'POST'], ['/robots.txt', 'GET'], ['/account', 'POST']]) { const r = await wire(base, path, 'broken', method); assert.equal(r.headers['cdn-cache-control'], undefined); assert.ok(!r.headers.vary?.toLowerCase().includes('accept')); if (method === 'GET') assert.equal(r.status, 200); }
  });
  await t.test('explicit listener/after-next lifecycle counterexamples remain disclosed unsupported boundaries', async () => {
    for (const order of ['late', 'wildcard', 'stop']) { const r = await wire(base, '/ordering', 'text/markdown', 'GET', { 'x-listener-order': order }); assert.equal(r.status, 200); assert.ok(r.headers['cache-control'].includes('public')); assert.ok(!r.headers.vary.toLowerCase().includes('accept')); }
    const thrown = await wire(base, '/ordering', 'text/markdown', 'GET', { 'x-listener-order': 'throw' }); assert.equal(thrown.status, 500); assert.equal(thrown.headers['cdn-cache-control'], undefined); assert.ok(!thrown.body.includes('SECRET'));
    for (const accept of ['text/html', 'text/markdown']) { const r = await wire(base, '/after-controller', accept); assert.equal(r.status, 403); assert.equal(r.headers['x-loads'], '1'); assert.equal(r.headers['x-html'], accept === 'text/html' ? '1' : '0'); }
  });
}
