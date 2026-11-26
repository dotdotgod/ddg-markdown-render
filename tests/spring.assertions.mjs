import assert from 'node:assert/strict';
import { request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { wire } from './spring.runtime.mjs';
const fixtures = JSON.parse(await readFile(new URL('fixtures/http/accept.json', import.meta.url), 'utf8'));
const auth = user => ({ Authorization: 'Basic ' + Buffer.from(user + ':demo-only').toString('base64') });
function policy(response, wildcard = false, origin = true) {
  const fields = response.headers.vary?.toLowerCase().split(',').map(s => s.trim()); assert.ok(fields); assert.equal(new Set(fields).size, fields.length);
  if (wildcard) assert.deepEqual(fields, ['*']);
  else assert.deepEqual([...fields].sort(), (origin ? ['accept', 'cookie', 'origin', 'x-example'] : ['accept', 'cookie', 'x-example']).sort());
  assert.ok(!fields.includes('x-attacker'));
  for (const [key, value] of [['cache-control', 'private, no-store'], ['cdn-cache-control', 'no-store'], ['cloudflare-cdn-cache-control', 'no-store']]) assert.equal(response.headers[key], value);
}
export async function verify(t, base) {
  await t.test('38 raw shared fixtures and duplicate lines', async nested => {
    for (const f of fixtures) await nested.test(f.name, async () => {
      const response = await wire(base, f.hasMarkdown ? '/' : '/html-only', f.accept); policy(response);
      assert.equal(response.status, typeof f.expected === 'number' ? f.expected : 200, f.name);
      if (typeof f.expected === 'string') assert.equal(response.headers['content-type'].replace(/;\s*/g, ';'), 'text/' + f.expected + ';charset=utf-8');
      else assert.equal(response.headers['x-loads'], '0');
    });
    const duplicate = await wire(base, '/', 'text/html;q=0.5', 'GET', { aCcEpT: 'text/markdown' }); assert.match(duplicate.headers['content-type'], /^text\/markdown/);
  });
  await t.test('native views, params/query, counters and wildcard', async () => {
    for (const path of ['/', '/posts/hello-world?q=' + encodeURIComponent('[x](javascript:alert(1)) 한글é'), '/account', '/host-account', '/wildcard']) for (const accept of ['text/html', 'text/markdown']) {
      const response = await wire(base, path, accept, 'GET', { ...auth('alice'), Vary: 'X-Attacker' }); assert.equal(response.status, 200); policy(response, path === '/wildcard');
      assert.equal(response.headers['x-loads'], '1'); assert.equal(response.headers['x-html-renders'], accept === 'text/html' ? '1' : '0'); assert.equal(response.headers['x-layout-renders'], accept === 'text/html' ? '1' : '0');
      assert.deepEqual(response.headers['set-cookie'], ['example=1; HttpOnly', 'example-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT']);
      if (response.headers['content-length'] !== undefined) assert.equal(Number(response.headers['content-length']), Buffer.byteLength(response.body));
      assert.ok(accept === 'text/html' ? response.body.includes('Existing host layout') : response.body.startsWith('# '));
      if (path.startsWith('/posts')) assert.ok(response.body.includes('한글é'));
      if (path.startsWith('/posts') && accept === 'text/markdown') assert.ok(response.body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
    }
  });
  await t.test('native security and post-controller/extra denials precede loading', async () => {
    for (const path of ['/account', '/host-account']) for (const accept of ['text/html', 'text/markdown', '', ' \t ', 'broken', 'application/json']) {
      const denied = await wire(base, path, accept); assert.equal(denied.status, 401); policy(denied); assert.equal(denied.headers['x-loads'], '0'); assert.equal(denied.headers['x-view-checks'], '0'); assert.equal(denied.headers['www-authenticate'], 'Basic realm="local-demo"'); assert.equal(denied.headers['set-cookie'].length, 2);
      const forbidden = await wire(base, path, accept, 'GET', auth('bob')); assert.equal(forbidden.status, 403); policy(forbidden); assert.equal(forbidden.headers['x-loads'], '0');
    }
    for (const accept of ['text/html', 'text/markdown']) for (const path of ['/account?gate-deny=1', '/post-deny', '/interceptor-deny']) {
      const response = await wire(base, path, accept, 'GET', auth('alice')); assert.equal(response.status, 403); policy(response); assert.equal(response.headers['x-loads'], '0'); assert.equal(response.headers['x-html-renders'], '0');
    }
    const hostOnly = await wire(base, '/host-account?gate-deny=1', 'text/markdown', 'GET', auth('alice')); assert.equal(hostOnly.status, 200); assert.equal(hostOnly.headers['x-view-checks'], '0');
  });
  await t.test('GET HEAD errors and native host status/challenge/cookies', async () => {
    const cases = [['/', 'text/html', {}, 200], ['/', 'text/markdown', {}, 200], ['/', '', {}, 200], ['/html-only', 'text/markdown', {}, 406], ['/account', 'text/html', {}, 401], ['/account', 'text/markdown', auth('bob'), 403], ['/posts/missing', 'text/markdown', {}, 404], ['/error-doc', 'text/html', {}, 500], ['/?render-throw=1', 'text/markdown', {}, 500], ['/?render-throw=1', 'text/html', {}, 500], ['/account?gate-throw=1', 'text/markdown', auth('alice'), 500], ['/host-throw', 'text/html', {}, 418], ['/send-error', 'broken', {}, 404], ['/redirect-doc', 'text/html', {}, 302]];
    for (const [path, accept, headers, status] of cases) {
      const get = await wire(base, path, accept, 'GET', headers), head = await wire(base, path, accept, 'HEAD', headers);
      assert.equal(get.status, status, path); assert.equal(head.status, status, path); assert.equal(head.bytes, 0); policy(get, false, path !== '/redirect-doc'); policy(head, false, path !== '/redirect-doc');
      for (const key of ['content-type', 'content-length', 'vary', 'cache-control', 'cdn-cache-control', 'cloudflare-cdn-cache-control', 'www-authenticate', 'set-cookie', 'location', 'x-loads', 'x-html-renders']) assert.deepEqual(head.headers[key], get.headers[key], path + ':' + key);
      assert.ok(!get.body.includes('SECRET'));
    }
  });
  await t.test('reset, forward, flushing and pass-through', async () => {
    for (const path of ['/forward-doc', '/reset-doc']) { const response = await wire(base, path); assert.equal(response.status, 200); policy(response); assert.ok(!response.body.includes('OLD')); }
    const reset = await wire(base, '/reset-buffer-doc', 'text/html'); policy(reset, false, false); assert.equal(reset.body, 'New host body');
    const flush = await wire(base, '/flush-doc'); assert.equal(flush.status, 200); policy(flush, false, false);
    for (const [path, method] of [['/api/echo', 'GET'], ['/robots.txt', 'GET'], ['/unregistered', 'GET'], ['/', 'POST']]) { const response = await wire(base, path, 'broken', method); assert.ok(!response.headers.vary?.toLowerCase().includes('accept')); assert.equal(response.headers['cdn-cache-control'], undefined); }
    const api = await wire(base, '/api/echo', 'application/json'); assert.equal(api.status, 200); assert.match(api.headers['content-type'], /application\/json/);
  });
  await t.test('concurrent request-scoped principal isolation', async () => {
    await Promise.all(Array.from({ length: 16 }, async (_, i) => { const user = i % 2 ? 'alice' : 'bob', response = await wire(base, '/account', i % 3 ? 'text/markdown' : 'text/html', 'GET', auth(user)); assert.equal(response.status, user === 'alice' ? 200 : 403); if (user === 'alice') assert.ok(response.body.includes('alice account')); else assert.ok(!response.body.includes('alice account')); }));
  });
  await t.test('incremental streaming and committed-error native abort', async () => {
    const chunks = await new Promise((resolve, reject) => { const started = Date.now(), arrivals = []; const req = request(base + '/stream-doc', res => { policy({ headers: res.headers }, false, false); res.on('data', data => arrivals.push({ time: Date.now() - started, value: data.toString() })); res.on('error', reject); res.on('end', () => resolve(arrivals)); }); req.on('error', reject); req.end(); });
    assert.equal(chunks.map(c => c.value).join(''), 'onetwo'); assert.ok(chunks.length >= 2); assert.ok(chunks.at(-1).time - chunks[0].time >= 200);
    const aborted = await new Promise((resolve, reject) => { const req = request(base + '/committed-error', res => { let body = ''; res.on('data', chunk => body += chunk); res.on('aborted', () => resolve({ status: res.statusCode, headers: res.headers, body })); res.on('error', error => { if (!res.aborted) reject(error); }); res.on('end', () => reject(new Error('Expected stream abort'))); }); req.on('error', reject); req.end(); });
    assert.equal(aborted.status, 200); policy(aborted, false, false); assert.ok(aborted.body.includes('Partial stream')); assert.ok(!aborted.body.includes('SECRET'));
  });
}
