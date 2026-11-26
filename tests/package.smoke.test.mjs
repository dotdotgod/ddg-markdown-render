import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { test } from 'node:test';

const exec = promisify(execFile);
const root = new URL('../', import.meta.url);

test('packed npm package works outside the workspace', { timeout: 120_000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-markdown-package-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const manifest = JSON.parse(await readFile(new URL('packages/next/package.json', root), 'utf8'));
  const { stdout } = await exec('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', temporary], {
    cwd: new URL('packages/next/', root), signal: t.signal,
  });
  const [packed] = JSON.parse(stdout);
  assert.equal(packed.name, manifest.name);
  assert.equal(packed.version, manifest.version);
  const files = packed.files.map(file => file.path);
  for (const path of ['LICENSE', 'README.md', 'package.json', 'dist/index.js', 'dist/index.d.ts', 'dist/proxy.js', 'dist/proxy.d.ts']) {
    assert.ok(files.includes(path), path);
  }
  assert.ok(files.every(path => ['LICENSE', 'README.md', 'package.json'].includes(path) || /^dist\/[a-z-]+\.(?:js|d\.ts)$/.test(path)), files.join('\n'));
  const consumer = join(temporary, 'consumer');
  await mkdir(consumer);
  await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
  await exec('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock',
    join(temporary, packed.filename), 'next@16.4.6', 'react@19.3.1', 'react-dom@19.3.1', '--registry=https://registry.npmjs.org'], {
    cwd: consumer, signal: t.signal, maxBuffer: 2 * 1024 * 1024,
  });
  const audit = await exec('npm', ['audit', '--omit=dev', '--json', '--registry=https://registry.npmjs.org'], { cwd: consumer, signal: t.signal });
  assert.equal(JSON.parse(audit.stdout).metadata.vulnerabilities.total, 0);
  t.diagnostic('Library + Next.js/React consumer audit: zero known advisories');
  const installed = join(consumer, 'node_modules/@dotdotgod/markdown-render-next');
  const installedManifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.ok(!installedManifest.private);
  assert.equal(installedManifest.version, manifest.version);
  assert.deepEqual(installedManifest.repository, manifest.repository);
  assert.equal(installedManifest.license, 'Apache-2.0');
  assert.equal(await readFile(join(installed, 'LICENSE'), 'utf8'), await readFile(new URL('LICENSE', root), 'utf8'));
  await writeFile(join(consumer, 'smoke.mjs'), `
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';
import { createMarkdownHandler, escapeMarkdownText, negotiate, varyAccept } from '@dotdotgod/markdown-render-next';
import { markdownProxy } from '@dotdotgod/markdown-render-next/proxy';
assert.equal(negotiate('text/markdown'), 'markdown');
assert.equal(negotiate(''), 'html');
assert.equal(escapeMarkdownText('# hello'), '\\\\# hello');
const headers = new Headers({ Vary: 'Origin' });
varyAccept(headers);
assert.equal(headers.get('vary'), 'Origin, Accept');
const request = new NextRequest('https://example.com/?q=ok', { headers: { Accept: 'text/markdown' } });
const proxy = markdownProxy(request, new URL('https://example.com/markdown-internal/home?q=ok'));
assert.equal(proxy.headers.get('x-middleware-rewrite'), 'https://example.com/markdown-internal/home?q=ok');
const html = markdownProxy(new NextRequest('https://example.com/', { headers: { Accept: '' } }), new URL('https://example.com/markdown-internal/home'));
assert.equal(html.headers.get('x-middleware-next'), '1');
assert.equal(html.headers.get('cache-control'), 'private, no-store');
const GET = createMarkdownHandler({ vary: ['X-Language'], load: () => ({ title: 'hello' }), render: data => '# ' + data.title });
const response = await GET(request, { params: Promise.resolve({}) });
assert.equal(response.headers.get('content-type'), 'text/markdown; charset=utf-8');
assert.equal(response.headers.get('vary'), 'Accept, X-Language');
assert.equal(await response.text(), '# hello');
`);
  await exec(process.execPath, ['smoke.mjs'], { cwd: consumer, signal: t.signal });
  await writeFile(join(consumer, 'smoke.ts'), `
import { createMarkdownHandler, type MarkdownView } from '@dotdotgod/markdown-render-next';
import { markdownProxy } from '@dotdotgod/markdown-render-next/proxy';
import { NextRequest } from 'next/server.js';
const view: MarkdownView<{ title: string }> = { load: () => ({ title: 'hello' }), render: data => data.title };
const handler = createMarkdownHandler(view);
void handler(new Request('https://example.com'), { params: Promise.resolve({}) });
markdownProxy(new NextRequest('https://example.com'), null);
`);
  await writeFile(join(consumer, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true,
      skipLibCheck: true, noEmit: true, types: [], lib: ['ES2022', 'DOM', 'DOM.Iterable'] },
    include: ['smoke.ts'],
  }));
  await exec(process.execPath, [fileURLToPath(new URL('node_modules/typescript/bin/tsc', root)), '-p', 'tsconfig.json'], {
    cwd: consumer, signal: t.signal,
  });
});
