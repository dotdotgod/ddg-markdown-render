import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMarkdown, documentURL, ReaderError } from '../src/network.js';

const response = (body = '# hello', status = 200, type = 'text/markdown; charset=utf-8') => new Response(body, { status, headers: { 'content-type': type } });
test('current document URL excludes fragment, preserves query, rejects schemes', () => {
  assert.equal(documentURL('https://example.test/doc?a=1#x'), 'https://example.test/doc?a=1');
  assert.throws(() => documentURL('file:///secret'), ReaderError);
});
test('GET contract and decoded body', async () => {
  const controller = new AbortController();
  const text = await fetchMarkdown('https://example.test/doc?a=1', controller.signal, async (url, options) => {
    assert.equal(url, 'https://example.test/doc?a=1');
    assert.deepEqual(options, { method: 'GET', headers: { Accept: 'text/markdown' }, credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: controller.signal });
    return response();
  });
  assert.equal(text, '# hello');
});
test('status, MIME, charset, malformed UTF-8 and size failures', async () => {
  for (const [result, code] of [
    [response('secret', 401), 'login'], [response('', 403), 'forbidden'],
    [response('', 404), 'missing'], [response('', 406), 'unsupported'],
    [response('', 500), 'server'], [response('', 206), 'status'],
    [response('<h1>secret</h1>', 200, 'text/html'), 'unsupported'],
    [response('', 200, 'text/markdown; charset=iso-8859-1'), 'encoding'],
    [response(new Uint8Array([0xff])), 'encoding'],
    [response('x'.repeat(65537)), 'size']
  ]) await assert.rejects(fetchMarkdown('https://example.test/', new AbortController().signal, async () => result), { code });
  assert.equal((await fetchMarkdown('https://example.test/', new AbortController().signal, async () => response('x'.repeat(65536)))).length, 65536);
});
test('transport errors never expose original details', async () => {
  await assert.rejects(fetchMarkdown('https://example.test/', new AbortController().signal, async () => { throw Error('secret URL'); }), error => error.code === 'transport' && !error.message.includes('secret'));
});
