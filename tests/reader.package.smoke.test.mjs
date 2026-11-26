import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

test('reader bundle imports in a fresh consumer and exact runtime graph audits clean', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ddg-reader-consumer-'));
  try {
    const manifest = JSON.parse(await readFile(new URL('../packages/reader/package.json', import.meta.url)));
    await writeFile(join(directory, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: manifest.dependencies }));
    execFileSync('npm', ['install', '--ignore-scripts', '--no-fund', '--no-audit'], { cwd: directory, stdio: 'pipe' });
    const audit = JSON.parse(execFileSync('npm', ['audit', '--omit=dev', '--json'], { cwd: directory, encoding: 'utf8' }));
    assert.equal(audit.metadata.vulnerabilities.total, 0);
    await writeFile(join(directory, 'reader.mjs'), await readFile(new URL('../packages/reader/dist/index.js', import.meta.url)));
    const result = execFileSync(process.execPath, ['--input-type=module', '-e', "const m=await import('./reader.mjs'); if(typeof m.openMarkdownReader!=='function') process.exit(1)"], { cwd: directory, encoding: 'utf8' });
    assert.equal(result, '');
  } finally { await rm(directory, { recursive: true, force: true }); }
});
