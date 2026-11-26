import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { renderMarkdown } from '../src/render.js';
import { fetchMarkdown } from '../src/network.js';

test('content node budget rejects code expansion before DOM creation', () => {
  const document = parseHTML('<html></html>').document;
  assert.doesNotThrow(() => renderMarkdown(document, '`x` '.repeat(6666), 'https://site.test/'));
  assert.throws(() => renderMarkdown({ createDocumentFragment() { assert.fail('created DOM'); } }, '`x` '.repeat(6667), 'https://site.test/'), { code: 'nodes' });
});
test('reject parser nesting ceiling before omitted content can be displayed', () => {
  const document = parseHTML('<html></html>').document;
  assert.doesNotThrow(() => renderMarkdown(document, '> '.repeat(18) + 'deep', 'https://site.test/'));
  for (const depth of [20, 40]) {
    assert.throws(() => renderMarkdown({ createDocumentFragment() { assert.fail('created DOM'); } }, '> '.repeat(depth) + 'deep', 'https://site.test/'), { code: 'nesting' });
  }
});
test('streamed decoded bytes counted across chunks; over-limit cancels', async () => {
  let cancelled = false;
  let chunk = 0;
  const body = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(chunk++ ? 1 : 65536)); },
    cancel() { cancelled = true; }
  });
  await assert.rejects(fetchMarkdown('https://site.test/', new AbortController().signal, async () => new Response(body, { headers: { 'content-type': 'text/markdown' } })), { code: 'size' });
  assert.equal(cancelled, true);
});
test('UTF-8 character split across stream chunks and empty body', async () => {
  const bytes = new TextEncoder().encode('한');
  const body = new ReadableStream({ start(controller) { controller.enqueue(bytes.slice(0, 1)); controller.enqueue(bytes.slice(1)); controller.close(); } });
  assert.equal(await fetchMarkdown('https://site.test/', new AbortController().signal, async () => new Response(body, { headers: { 'content-type': 'Text/Markdown; Charset="UTF-8"' } })), '한');
  assert.equal(await fetchMarkdown('https://site.test/', new AbortController().signal, async () => new Response('', { headers: { 'content-type': 'text/markdown' } })), '');
});
test('redirect-shaped responses are rejected without reading body', async () => {
  let cancelled = false;
  await assert.rejects(fetchMarkdown('https://site.test/', new AbortController().signal, async () => ({ status: 200, redirected: true, body: { async cancel() { cancelled = true; } } })), { code: 'transport' });
  assert.equal(cancelled, true);
});
