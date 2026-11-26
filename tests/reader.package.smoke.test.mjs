import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { test } from 'node:test';

const exec = promisify(execFile);
const root = new URL('../', import.meta.url);
const reader = new URL('packages/reader/', root);
const name = '@dotdotgod/markdown-reader';
const version = '0.1.0-alpha.0';
const registry = 'https://registry.npmjs.org/';
const files = [
  'LICENSE', 'README.md', 'THIRD_PARTY_NOTICES.md', 'dist/index.js',
  'index.d.ts', 'package.json', 'src/index.js', 'src/network.js', 'src/render.js',
];

test('packed reader has public alpha metadata and works in a fresh audited consumer', { timeout: 120_000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-reader-consumer-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));

  // Read the artifact, not stdout: pnpm prepack output can precede npm's JSON.
  await exec('npm', ['pack', '--ignore-scripts=false', '--pack-destination', temporary], {
    cwd: reader, signal: t.signal,
  });
  const filename = `dotdotgod-markdown-reader-${version}.tgz`;
  assert.deepEqual(await readdir(temporary), [filename]);
  const tarball = join(temporary, filename);
  const bytes = await readFile(tarball);
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
  const { stdout: inventory } = await exec('tar', ['-tzf', tarball], { signal: t.signal });
  assert.deepEqual(inventory.trim().split('\n').sort(), files.map(file => `package/${file}`));
  t.diagnostic(`${filename}: ${files.length} files, ${bytes.length} bytes, ${integrity}`);
  t.diagnostic(`Tarball files: ${files.join(', ')}`);

  const consumer = join(temporary, 'consumer');
  await mkdir(consumer);
  await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
  const options = { cwd: consumer, signal: t.signal };
  await exec('npm', ['install', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=true', `--registry=${registry}`, tarball], options);

  const installed = join(consumer, 'node_modules', name);
  const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
  assert.equal(manifest.name, name);
  assert.equal(manifest.version, version);
  assert.ok(!Object.hasOwn(manifest, 'private'));
  assert.match(manifest.description, /\S/);
  assert.deepEqual(manifest.repository, {
    type: 'git', url: 'https://github.com/dotdotgod/ddg-markdown-render.git', directory: 'packages/reader',
  });
  assert.deepEqual(manifest.publishConfig, { access: 'public', tag: 'alpha', registry });
  assert.equal(manifest.type, 'module');
  assert.deepEqual(manifest.exports, { '.': { types: './index.d.ts', import: './src/index.js' } });
  assert.equal(manifest.scripts.prepack, 'pnpm run build');
  assert.equal(manifest.license, 'Apache-2.0');
  assert.deepEqual(await readFile(join(installed, 'LICENSE')), await readFile(new URL('LICENSE', root)));
  assert.deepEqual(await readFile(join(installed, 'THIRD_PARTY_NOTICES.md')), await readFile(new URL('THIRD_PARTY_NOTICES.md', reader)));

  const lock = JSON.parse(await readFile(join(consumer, 'package-lock.json'), 'utf8'));
  assert.equal(lock.packages[`node_modules/${name}`].integrity, integrity);
  assert.equal(lock.packages['node_modules/markdown-it'].version, '15.0.3');
  assert.equal(lock.packages['node_modules/@mdit/plugin-tasklist'].version, '1.3.0');
  const { stdout: audit } = await exec('npm', ['audit', '--omit=dev', '--json', `--registry=${registry}`], options);
  const { metadata } = JSON.parse(audit);
  assert.equal(metadata.vulnerabilities.total, 0);
  t.diagnostic(`Fresh npm audit --omit=dev: ${metadata.vulnerabilities.total} vulnerabilities; dependencies ${JSON.stringify(metadata.dependencies)}`);

  const assertEsm = entry => `
import assert from 'node:assert/strict';
import * as reader from ${JSON.stringify(entry)};
assert.deepEqual(Object.keys(reader), ['openMarkdownReader']);
assert.equal(typeof reader.openMarkdownReader, 'function');
`;
  await writeFile(join(consumer, 'smoke.mjs'), assertEsm(name));
  await exec(process.execPath, ['smoke.mjs'], options);
  // Import the shipped browser bundle outside the consumer's node_modules lookup path.
  await writeFile(join(temporary, 'reader.mjs'), await readFile(join(installed, 'dist/index.js')));
  await exec(process.execPath, ['--input-type=module', '-e', assertEsm('./reader.mjs')], { cwd: temporary, signal: t.signal });

  await writeFile(join(consumer, 'smoke.ts'), `
import { openMarkdownReader } from '${name}';
const open: () => void = openMarkdownReader;
open();
// @ts-expect-error The reader accepts no arbitrary URL.
openMarkdownReader('https://example.com');
`);
  const tsc = fileURLToPath(new URL('node_modules/typescript/bin/tsc', root));
  await exec(process.execPath, [tsc, '--noEmit', '--strict', '--module', 'NodeNext', '--target', 'ES2022', '--lib', 'ES2022,DOM', 'smoke.ts'], options);
});
