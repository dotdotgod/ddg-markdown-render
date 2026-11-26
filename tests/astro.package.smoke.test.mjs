import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { test } from 'node:test';

const exec = promisify(execFile);
const root = new URL('../', import.meta.url);

test('Astro package imports, types and builds outside the workspace without Next/React', { timeout: 180_000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-astro-package-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'SYSTEMROOT'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
  Object.assign(env, { ASTRO_TELEMETRY_DISABLED: '1', WRANGLER_SEND_METRICS: 'false', CI: '1' });
  const manifest = JSON.parse(await readFile(new URL('packages/astro/package.json', root), 'utf8'));
  const { stdout } = await exec('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', temporary], {
    cwd: new URL('packages/astro/', root), signal: t.signal, env,
  });
  const [packed] = JSON.parse(stdout);
  assert.equal(packed.name, manifest.name);
  assert.equal(packed.version, manifest.version);
  const files = packed.files.map(file => file.path);
  for (const path of ['LICENSE', 'README.md', 'package.json', 'dist/index.js', 'dist/index.d.ts', 'dist/middleware.js', 'dist/middleware.d.ts']) assert.ok(files.includes(path), path);
  assert.ok(files.every(path => ['LICENSE', 'README.md', 'package.json'].includes(path) || /^dist\/[a-z-]+\.(?:js|d\.ts)$/.test(path)), files.join('\n'));
  const consumer = join(temporary, 'consumer');
  await mkdir(consumer);
  await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
  await exec('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock',
    process.env.ASTRO_PACKAGE_SOURCE ?? join(temporary, packed.filename), 'astro@7.4.13', 'typescript@5.9.3',
    '--registry=https://registry.npmjs.org'], { cwd: consumer, env, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  const audit = await exec('npm', ['audit', '--omit=dev', '--json', '--registry=https://registry.npmjs.org'], { cwd: consumer, env, signal: t.signal });
  assert.equal(JSON.parse(audit.stdout).metadata.vulnerabilities.total, 0);
  t.diagnostic('Library + Astro peer consumer audit: zero known advisories; no Cloudflare tooling installed');
  for (const dependency of ['miniflare', 'wrangler', '@astrojs/cloudflare', '@cloudflare/vite-plugin']) await assert.rejects(access(join(consumer, 'node_modules', dependency)));
  const installed = join(consumer, 'node_modules/@dotdotgod/markdown-render-astro');
  const installedManifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.ok(!installedManifest.private);
  assert.equal(installedManifest.name, manifest.name);
  assert.equal(installedManifest.version, manifest.version);
  assert.deepEqual(installedManifest.repository, manifest.repository);
  assert.equal(installedManifest.publishConfig.access, 'public');
  assert.equal(installedManifest.publishConfig.tag, 'alpha');
  assert.equal(installedManifest.license, 'Apache-2.0');
  assert.equal(await readFile(join(installed, 'LICENSE'), 'utf8'), await readFile(new URL('LICENSE', root), 'utf8'));
  for (const dependency of ['next', 'react', 'react-dom']) await assert.rejects(access(join(consumer, 'node_modules', dependency)));
  await writeFile(join(consumer, 'smoke.mjs'), `
import assert from 'node:assert/strict';
import { createMarkdownHandler, createMarkdownMiddleware, escapeMarkdownText, negotiate, varyAccept } from '@dotdotgod/markdown-render-astro';
assert.equal(negotiate('text/markdown'), 'markdown');
assert.equal(negotiate('text/html'), 'html');
assert.equal(negotiate(''), 'html');
assert.equal(escapeMarkdownText('# hello'), '\\\\# hello');
const headers = new Headers({ Vary: 'Origin' }); varyAccept(headers); assert.equal(headers.get('vary'), 'Origin, Accept');
const handler = createMarkdownHandler({ load: ({ params }) => params.slug, render: data => '# ' + data });
const middleware = createMarkdownMiddleware({ resolve: () => handler, vary: ['X-Language'] });
for (const accept of ['text/html', '', 'text/markdown']) {
 const request = new Request('https://example.com/posts/hello', { headers: { Accept: accept } });
 const response = await middleware({ request, params: { slug: 'hello' }, url: new URL(request.url), locals: {}, cookies: {} }, () => new Response('<h1>hello</h1>', { headers: { 'Content-Type': 'text/html' } }));
 assert.equal(await response.text(), accept === 'text/markdown' ? '# hello' : '<h1>hello</h1>');
 assert.equal(response.headers.get('vary'), 'Accept, X-Language');
 assert.equal(response.headers.get('cache-control'), 'private, no-store');
}
`);
  await exec(process.execPath, ['smoke.mjs'], { cwd: consumer, env, signal: t.signal });
  await writeFile(join(consumer, 'smoke.ts'), `
import type { APIContext, MiddlewareHandler } from 'astro';
import { createMarkdownHandler, createMarkdownMiddleware, type MarkdownView } from '@dotdotgod/markdown-render-astro';
const view: MarkdownView<{ title: string }> = { load: ({ params }) => ({ title: params.slug ?? 'home' }), render: data => data.title };
const handler = createMarkdownHandler(view);
const middleware: MiddlewareHandler = createMarkdownMiddleware({ resolve: () => handler });
export async function check(context: APIContext) { return handler(context); }
void middleware;
`);
  await writeFile(join(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions: {
    target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, skipLibCheck: true,
    noEmit: true, types: [], lib: ['ES2022', 'DOM', 'DOM.Iterable'],
  }, include: ['smoke.ts'] }));
  await exec(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'], { cwd: consumer, env, signal: t.signal });
  // Optional host tooling is a separate boundary; do not hide its workspace advisories in the library audit.
  await exec('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock',
    '@astrojs/cloudflare@14.4.9', 'wrangler@4.168.0', '--registry=https://registry.npmjs.org'], { cwd: consumer, env, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  const optionalAudit = await exec('npm', ['audit', '--omit=dev', '--json', '--registry=https://registry.npmjs.org'], { cwd: consumer, env, signal: t.signal });
  assert.equal(JSON.parse(optionalAudit.stdout).metadata.vulnerabilities.total, 0);
  t.diagnostic('Separate optional Cloudflare host tooling audit: zero known advisories');
  await exec('npm', ['rebuild', 'esbuild', 'workerd'], { cwd: consumer, env, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  await cp(new URL('examples/astro-cloudflare/', root), consumer, {
    recursive: true,
    filter: source => !['node_modules', 'package.json', 'tsconfig.json', 'README.md', 'dist', '.astro', '.wrangler'].includes(basename(source))
      && !basename(source).startsWith('.env') && !basename(source).startsWith('.dev.vars'),
  });
  await writeFile(join(consumer, 'tsconfig.json'), '{"extends":"astro/tsconfigs/strict","include":[".astro/types.d.ts","src/**/*"],"exclude":["dist"]}\n');
  const require = createRequire(join(consumer, 'package.json'));
  const cli = join(dirname(require.resolve('astro/package.json')), 'bin/astro.mjs');
  await exec(process.execPath, [cli, 'build'], { cwd: consumer, env, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  await access(join(consumer, 'dist/server/entry.mjs'));
});
