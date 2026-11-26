import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { openMarkdownReader } from '../src/index.js';

function environment() {
  const { document, window } = parseHTML('<html><body><button>Open</button></body></html>');
  const location = { href: 'https://site.test/doc?q=1#part' };
  Object.defineProperty(window, 'location', { value: location, configurable: true });
  let interval;
  let timeout;
  let requested;
  let resolve;
  window.setInterval = fn => { interval = fn; return 1; };
  window.clearInterval = () => { interval = null; };
  window.setTimeout = fn => { timeout = fn; return 2; };
  window.clearTimeout = () => { timeout = null; };
  window.fetch = (url, options) => { requested = { url, options }; return new Promise(done => { resolve = done; }); };
  const create = document.createElement.bind(document);
  document.createElement = name => {
    const node = create(name);
    if (name === 'dialog') {
      node.showModal = () => { node.open = true; };
      node.close = () => { node.open = false; };
    }
    return node;
  };
  globalThis.document = document;
  return { document, window, location, resolve: value => resolve(value), resolver: () => resolve, tick: () => interval?.(), deadline: () => timeout?.(), requested: () => requested, hasInterval: () => !!interval };
}
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const body = text => new Response(text, { headers: { 'content-type': 'text/markdown' } });
const shadow = env => env.document.querySelector('[data-markdown-reader]').shadowRoot;

test('idempotent open, fragment ignored, ready and close/reopen discard body and request', async () => {
  const env = environment();
  openMarkdownReader(); openMarkdownReader();
  assert.equal(env.document.querySelectorAll('[data-markdown-reader]').length, 1);
  assert.equal(shadow(env).querySelector('main'), null);
  assert.equal(shadow(env).querySelector('section').getAttribute('aria-label'), '문서 읽기');
  assert.equal(env.requested().url, 'https://site.test/doc?q=1');
  env.location.href += 'more'; env.tick();
  assert.ok(env.hasInterval());
  env.resolve(body('# Welcome')); await settle();
  assert.equal(shadow(env).querySelector('h1').textContent, 'Welcome');
  shadow(env).querySelector('[data-close]').click();
  assert.equal(env.document.querySelector('[data-markdown-reader]'), null);
  assert.equal(env.hasInterval(), false);
  openMarkdownReader();
  assert.equal(shadow(env).querySelector('h1'), null);
  env.window.dispatchEvent(new env.window.Event('pagehide'));
});
test('immediate URL check rejects stale response before next polling interval', async () => {
  const env = environment(); openMarkdownReader();
  env.location.href = 'https://site.test/new';
  env.resolve(body('# secret old page')); await settle();
  assert.equal(env.document.querySelector('[data-markdown-reader]'), null);
  assert.match(env.document.body.lastElementChild.shadowRoot.querySelector('[role=status]').textContent, /페이지가 변경/);
  env.window.dispatchEvent(new env.window.Event('pagehide'));
  assert.doesNotMatch(env.document.body.textContent, /페이지가 변경/);
});
test('close and reopen reject old generations even when fetch ignores abort', async () => {
  const env = environment(); openMarkdownReader();
  const oldResolve = env.resolver();
  const oldRequest = env.requested();
  shadow(env).querySelector('[data-close]').click();
  assert.equal(oldRequest.options.signal.aborted, true);
  openMarkdownReader();
  // Capture each resolver rather than relying on aborted mock fetch behavior.
  env.resolve(body('# fresh')); await settle();
  assert.equal(shadow(env).querySelector('h1').textContent, 'fresh');
  oldResolve(body('# stale')); await settle();
  assert.equal(shadow(env).querySelector('h1').textContent, 'fresh');
  env.window.dispatchEvent(new env.window.Event('pagehide'));
});
test('network deadline and login show safe messages with retry', async () => {
  const env = environment(); openMarkdownReader();
  const oldResolve = env.resolver();
  env.deadline();
  assert.equal(env.requested().options.signal.aborted, true);
  assert.match(shadow(env).querySelector('[role=status]').textContent, /시간/);
  shadow(env).querySelector('[data-retry]').click();
  oldResolve(body('# expired generation')); await settle();
  assert.equal(shadow(env).querySelector('h1'), null);
  env.resolve(new Response('raw private error', { status: 401 })); await settle();
  assert.match(shadow(env).querySelector('[role=status]').textContent, /로그인/);
  assert.doesNotMatch(shadow(env).querySelector('dialog').textContent, /raw private error/);
  env.window.dispatchEvent(new env.window.Event('pagehide'));
});
