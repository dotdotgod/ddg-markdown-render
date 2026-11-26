import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server.js';
import { markdownProxy } from '../dist/proxy.js';

const request = (accept, extra = {}) => new NextRequest('https://example.com/post?q=ok', {
  headers: { Accept: accept, ...extra },
});
const target = new URL('https://example.com/markdown-internal/post?q=ok');

test('registered document rewrites preserve query; HTML remains the default', () => {
  const markdown = markdownProxy(request('text/markdown'), target);
  assert.equal(markdown.headers.get('x-middleware-rewrite'), target.href);
  assert.equal(markdown.headers.get('vary'), 'Accept');
  const html = markdownProxy(request('*/*'), target);
  assert.equal(html.headers.get('x-middleware-rewrite'), null);
  assert.equal(html.headers.get('x-middleware-next'), '1');
});

test('unavailable representation and malformed Accept fail without rewriting', () => {
  assert.equal(markdownProxy(request('text/markdown'), null).status, 406);
  assert.equal(markdownProxy(request('broken'), target).status, 400);
});

test('React/prefetch traffic passes through', () => {
  for (const headers of [{ RSC: '1' }, { 'Next-Router-Prefetch': '1' }, { purpose: 'prefetch' }]) {
    assert.equal(markdownProxy(request('text/markdown', headers), target).headers.get('x-middleware-rewrite'), null);
  }
});

test('rewrites cannot relay credentials across origins or use URL credentials', () => {
  for (const destination of ['https://attacker.example/post', 'https://user:password@example.com/post']) {
    assert.throws(() => markdownProxy(request('text/markdown'), new URL(destination)), TypeError);
  }
});
