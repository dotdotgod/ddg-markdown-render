import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { prepare, start, wire, rawHead } from './laravel.runtime.mjs';
import { verify } from './laravel.assertions.mjs';
for (const mode of ['builtin', 'fpm']) test('Laravel native HTTP ' + mode, { timeout: 240000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-laravel-http-')), cleanup = [() => rm(temporary, { recursive: true, force: true })];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const built = await prepare(t, temporary);
  const base = await start(t, built.app, built.env, mode, cleanup);
  await verify(t, base, built.app);
  // A separate app copy chooses the ordinary terminal host front controller at setup, never per-request.
  const terminal = join(temporary, 'terminal'); await cp(built.app, terminal, { recursive: true, filter: path => !['httpd.pid', 'php-fpm.pid', 'httpd.conf', 'php-fpm.conf', 'config.php'].includes(path.split('/').at(-1)) });
  await cp(join(terminal, 'public/terminal.php'), join(terminal, 'public/index.php'));
  const terminalBase = await start(t, terminal, built.env, mode, cleanup);
  await t.test('positive terminal host finalizer restores late and stopped event response policy', async () => {
    for (const order of ['late', 'wildcard', 'stop']) for (const method of ['GET', 'HEAD']) {
      const response = await wire(terminalBase, '/ordering', 'text/markdown', method, { 'x-listener-order': order });
      assert.equal(response.status, 200); assert.equal(response.headers['cache-control'], 'no-store, private');
      assert.equal(response.headers['cdn-cache-control'], 'no-store'); assert.equal(response.headers['cloudflare-cdn-cache-control'], 'no-store');
      assert.deepEqual(response.headers.vary.toLowerCase().split(',').map(x => x.trim()).sort(), (order === 'stop' ? ['accept', 'cookie', 'origin', 'x-example'] : ['accept', 'cookie', order === 'late' ? 'late-host' : 'wildcard-host', 'origin', 'x-example']).sort());
      assert.equal(response.headers['set-cookie'].length, 2); assert.ok(response.headers['set-cookie'].some(x => x.startsWith('example=1;'))); assert.ok(response.headers['set-cookie'].some(x => x.startsWith('example-second=2;') && x.includes('expires=Wed, 01 Jan 2031'))); assert.equal(response.headers['x-loads'], '1');
      assert.equal(response.bytes === 0, method === 'HEAD'); if (method === 'GET') assert.ok(response.body.startsWith('# public document'));
      if (method === 'HEAD') await rawHead(terminalBase, '/ordering', 'text/markdown', { 'x-listener-order': order });
    }
    await rawHead(terminalBase, '/ordering', 'text/markdown');
  });
  await runOwned('php', ['artisan', 'config:clear'], { cwd: built.app, env: built.env, signal: t.signal });
  const report = await runOwned('composer', ['audit', '--no-dev', '--format=json'], { cwd: built.app, env: built.env, signal: t.signal });
  t.diagnostic('Locked host required dependency audit: ' + report.stdout.trim());
});
