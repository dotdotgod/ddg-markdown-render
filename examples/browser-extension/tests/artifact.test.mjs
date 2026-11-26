import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const { parseHTML } = createRequire(new URL('../../../packages/reader/package.json', import.meta.url))('linkedom');

const root = new URL('../', import.meta.url);
const json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));

test('manifest grants only activeTab+scripting with a module worker and no normal popup', async () => {
  const manifest = await json('manifest.json');
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.minimum_chrome_version, '127');
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting']);
  assert.deepEqual(manifest.background, { service_worker: 'service-worker.js', type: 'module' });
  assert.deepEqual(manifest.action, { default_title: 'Read Markdown' });
  for (const field of ['host_permissions', 'optional_host_permissions', 'content_scripts', 'web_accessible_resources', 'externally_connectable']) {
    assert.equal(manifest[field], undefined);
  }
});

test('worker registration dispatches actions and handles rejected platform calls without sensitive logging', async () => {
  let listener;
  const calls = [];
  const chrome = {
    tabs: { async query() { return [{ id: 7, windowId: 3 }]; } },
    action: {
      onClicked: { addListener(value) { listener = value; } },
      async setPopup(options) { calls.push(options); },
      async openPopup() { throw Error('private URL/body'); },
    },
    scripting: { async executeScript() { throw Error('private URL/body'); } },
  };
  const source = await readFile(new URL('dist/service-worker.js', root), 'utf8');
  const context = vm.createContext({ chrome, URL, console: { error() { assert.fail('must not log private errors'); } } });
  vm.runInContext(source, context);
  assert.equal(typeof listener, 'function');
  await listener({ id: 7, windowId: 3, url: 'https://example.com/' });
  assert.equal(calls.at(-1).popup, '');
});

test('reexecuting the content entry keeps the first core function in the isolated world', async () => {
  const entry = await readFile(new URL('src/content.js', root), 'utf8');
  const source = entry.replace(/^import .*;\n/m, '');
  let firstCalls = 0;
  let secondCalls = 0;
  const context = vm.createContext({ openMarkdownReader() { firstCalls++; } });
  vm.runInContext(`(() => { ${source} })()`, context);
  context.openMarkdownReader = () => { secondCalls++; };
  vm.runInContext(`(() => { ${source} })()`, context);
  assert.equal(firstCalls, 2);
  assert.equal(secondCalls, 0);
});

test('actual built IIFE reinjection reuses one host and request, then reopens after close', async () => {
  const { document, window } = parseHTML('<html><body></body></html>');
  Object.defineProperty(window, 'location', { value: { href: 'https://example.com/doc' }, configurable: true });
  window.setInterval = window.setTimeout = () => 1;
  window.clearInterval = window.clearTimeout = () => {};
  let requests = 0;
  window.fetch = () => { requests++; return new Promise(() => {}); };
  const create = document.createElement.bind(document);
  document.createElement = name => {
    const node = create(name);
    if (name === 'dialog') {
      node.showModal = () => { node.open = true; };
      node.close = () => { node.open = false; };
    }
    return node;
  };
  const context = vm.createContext({ document, URL, AbortController, TextDecoder });
  const content = await readFile(new URL('dist/content.js', root), 'utf8');
  vm.runInContext(content, context);
  vm.runInContext(content, context);
  assert.equal(document.querySelectorAll('[data-markdown-reader]').length, 1);
  assert.equal(requests, 1);
  document.querySelector('[data-markdown-reader]').shadowRoot.querySelector('[data-close]').click();
  assert.equal(document.querySelectorAll('[data-markdown-reader]').length, 0);
  vm.runInContext(content, context);
  assert.equal(document.querySelectorAll('[data-markdown-reader]').length, 1);
  assert.equal(requests, 2);
  window.dispatchEvent(new window.Event('pagehide'));
});

test('built unpacked directory contains only local runtime assets and bundled content is an IIFE', async () => {
  assert.deepEqual((await readdir(new URL('dist/', root))).sort(), ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'content.js', 'error.html', 'manifest.json', 'service-worker.js']);
  assert.deepEqual(await json('dist/manifest.json'), await json('manifest.json'));
  const content = await readFile(new URL('dist/content.js', root), 'utf8');
  assert.match(content, /\(\(\) => \{/);
  assert.doesNotThrow(() => new vm.Script(content));
  assert.doesNotMatch(content, /\beval\s*\(|\bnew Function\s*\(/);
  const entry = await readFile(new URL('src/content.js', root), 'utf8');
  assert.match(entry, /import \{ openMarkdownReader \} from '@dotdotgod\/markdown-reader'/);
  assert.match(entry, /__dotdotgodMarkdownReaderOpen\(\)/);
  assert.doesNotMatch(entry, /fetch\s*\(/);
  const popup = await readFile(new URL('dist/error.html', root), 'utf8');
  assert.match(popup, /<html lang="en">/);
  assert.match(popup, /<h1>/);
  assert.match(popup, /try again/i);
  assert.doesNotMatch(popup, /<script|https?:\/\/|\bon\w+=/i);
});
