import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { documentHeaders, request, safeEnv, startNuxt } from './nuxt.runtime.mjs';
const exec = promisify(execFile);
const root = new URL('../', import.meta.url);

test('private tarball imports/types/module/build/HTTP outside the workspace', { timeout: 240000 }, async t => {
  const cleanup = [];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-nuxt-package-'));
  cleanup.push(() => rm(temporary, { recursive: true, force: true }));
  const env = safeEnv();
  const { stdout } = await exec('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', temporary], { cwd: new URL('packages/nuxt/', root), env, signal: t.signal });
  const [packed] = JSON.parse(stdout); const files = packed.files.map(x => x.path);
  for (const file of ['LICENSE', 'README.md', 'package.json', 'dist/index.js', 'dist/index.d.ts', 'dist/module.js', 'dist/module.d.ts', 'dist/runtime/plugin.js']) assert.ok(files.includes(file), file);
  assert.ok(files.every(file => ['LICENSE', 'README.md', 'package.json'].includes(file) || /^dist\/(?:runtime\/)?[a-z-]+\.(?:js|d\.ts)$/.test(file)), files.join('\n'));
  const consumer = join(temporary, 'consumer'); await mkdir(consumer);
  await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
  await exec('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org', join(temporary, packed.filename), 'nuxt@4.6.4', 'nitropack@2.13.6', 'h3@1.15.11', '@nuxt/kit@4.6.4', '@nuxt/schema@4.6.4', 'vue@3.5.44'], { cwd: consumer, env, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  const installed = join(consumer, 'node_modules/@dotdotgod/markdown-render-nuxt');
  const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.equal(manifest.private, true); assert.equal(manifest.license, 'Apache-2.0'); assert.equal(manifest.version, '0.1.0-alpha.0'); assert.equal(manifest.dependencies, undefined);
  assert.equal(await readFile(join(installed, 'LICENSE'), 'utf8'), await readFile(new URL('LICENSE', root), 'utf8'));
  for (const dependency of ['next', 'react', 'astro', 'wrangler', 'miniflare']) await assert.rejects(access(join(consumer, 'node_modules', dependency)));
  let audit;
  try { audit = await exec('npm', ['audit', '--omit=dev', '--json', '--registry=https://registry.npmjs.org'], { cwd: consumer, env, signal: t.signal, maxBuffer: 4 * 1024 * 1024 }); }
  catch (error) { if (!error.stdout) throw error; audit = error; }
  const report = JSON.parse(audit.stdout); assert.ok(report.metadata?.vulnerabilities, audit.stdout);
  t.diagnostic('Required library + Nuxt graph audit: ' + JSON.stringify(report.metadata.vulnerabilities));
  for (const [name, advisory] of Object.entries(report.vulnerabilities ?? {})) t.diagnostic(name + ': ' + JSON.stringify(advisory.via));
  await writeFile(join(consumer, 'smoke.mjs'), `import assert from 'node:assert/strict';
import { negotiate, createMarkdownHandler, createMarkdownMiddleware, escapeMarkdownText } from '@dotdotgod/markdown-render-nuxt';
import module from '@dotdotgod/markdown-render-nuxt/module';
assert.equal(typeof module, 'function'); assert.equal(negotiate(''), 'html'); assert.equal(negotiate('text/markdown'), 'markdown');
assert.equal(typeof createMarkdownMiddleware({ resolve: () => createMarkdownHandler({ load: () => 'ok', render: x => x }) }), 'function');
assert.equal(escapeMarkdownText('# text'), '\\\\# text');`);
  await exec(process.execPath, ['smoke.mjs'], { cwd: consumer, env, signal: t.signal });
  // Type tooling is installed only after the required-consumer audit boundary.
  await exec('npm', ['install', '--save-dev', '--ignore-scripts', '--no-audit', '--no-fund', 'typescript@5.9.3', '@types/node@22.20.5'], { cwd: consumer, env, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  await writeFile(join(consumer, 'smoke.ts'), `import type { H3Event } from 'h3';
import type { NuxtModule } from '@nuxt/schema';
import module, { type ModuleOptions } from '@dotdotgod/markdown-render-nuxt/module';
import { createMarkdownHandler, createMarkdownMiddleware, type MarkdownView } from '@dotdotgod/markdown-render-nuxt';
const view: MarkdownView<string> = { load: ({ event }) => event.path, render: data => data };
const handler = createMarkdownHandler(view); const integration: NuxtModule<ModuleOptions> = module;
export const run = (event: H3Event) => handler(event); void integration; void createMarkdownMiddleware({ resolve: () => handler });`);
  await writeFile(join(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'NodeNext', moduleResolution: 'NodeNext', strict: true, skipLibCheck: true, noEmit: true }, include: ['smoke.ts'] }));
  await exec(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'], { cwd: consumer, env, signal: t.signal });
  await cp(new URL('examples/nuxt/', root), consumer, { recursive: true, filter: source => !['node_modules', 'package.json', 'tsconfig.json', 'README.md', '.nuxt', '.output'].includes(basename(source)) && !basename(source).startsWith('.env') });
  await runOwned(process.execPath, ['node_modules/nuxt/bin/nuxt.mjs', 'build'], { cwd: consumer, env, timeout: 120000, signal: t.signal, maxBuffer: 2 * 1024 * 1024 });
  const base = await startNuxt(t, consumer, 'production', undefined, cleanup);
  for (const accept of ['text/html', 'text/markdown']) {
    const response = await request(base, '/account', accept, { headers: { 'x-example-user': 'alice' } });
    assert.equal(response.status, 200); assert.equal(response.headers['content-type'], accept + '; charset=utf-8'); documentHeaders(response);
    assert.equal(response.headers['x-loads'], '1'); assert.equal(response.headers['x-html-renders'], accept === 'text/html' ? '1' : '0');
  }
  t.diagnostic('Packed ' + files.length + ' files; sha1=' + packed.shasum + '; independent Nuxt production HTML/Markdown passed');
  await t.test('required Nuxt consumer has no known advisories (G5 release gate)', () => assert.equal(report.metadata.vulnerabilities.total, 0));
});
