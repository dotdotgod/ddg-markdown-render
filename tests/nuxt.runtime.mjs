import assert from 'node:assert/strict';
import { ownedProcess } from './nuxt.process.mjs';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

export const safeEnv = () => ({ ...Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'SYSTEMROOT'].filter(key => process.env[key]).map(key => [key, process.env[key]])), NUXT_TELEMETRY_DISABLED: '1', CI: '1', NITRO_SHUTDOWN_TIMEOUT: '1000' });
export async function startNuxt(t, cwd, mode, cli, cleanup) {
  const reservation = createServer(); reservation.listen(0, '127.0.0.1'); await once(reservation, 'listening');
  const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
  const owned = ownedProcess(process.execPath, mode === 'dev' ? [cli, 'dev', '--host', '127.0.0.1', '--port', String(port), '--no-fork'] : ['.output/server/index.mjs'], {
    cwd, env: { ...safeEnv(), PORT: String(port), HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32',
  });
  const child = owned.child;
  cleanup.push(owned.stop);
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 240; i++) {
    t.signal.throwIfAborted(); if (owned.error()) throw owned.error(); if (child.exitCode !== null) throw new Error(owned.output());
    try { if ((await fetch(base + '/api/health', { signal: AbortSignal.any([t.signal, AbortSignal.timeout(1000)]) })).ok) return base; } catch { t.signal.throwIfAborted(); }
    await delay(250, undefined, { signal: t.signal });
  }
  assert.fail('Nuxt startup timeout: ' + owned.output());
}

// Native HTTP preserves absent vs empty, duplicate request fields, all response cookies and HEAD wire bytes.
export function request(base, path, accept = 'text/markdown', { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const raw = ['Host', new URL(base).host, ...(accept === null ? [] : ['Accept', accept]), ...Object.entries(headers).flat()];
    const req = httpRequest(base + path, { method, headers: raw, timeout: 30000 }, incoming => {
      const chunks = []; incoming.on('data', chunk => chunks.push(chunk)); incoming.on('error', reject);
      incoming.on('end', () => resolve({ status: incoming.statusCode, headers: incoming.headers, body: Buffer.concat(chunks).toString('utf8'), bytes: Buffer.concat(chunks).length }));
    });
    req.on('timeout', () => req.destroy(new Error('HTTP timeout'))); req.on('error', reject); req.end();
  });
}
export function documentHeaders(response, wildcard = false) {
  const vary = (response.headers.vary ?? '').toLowerCase().split(',').map(x => x.trim());
  assert.equal(new Set(vary).size, vary.length, 'deduplicate final Vary');
  if (wildcard) assert.deepEqual(vary, ['*']); else { assert.ok(vary.includes('accept')); assert.ok(vary.includes('x-example')); assert.ok(vary.includes('cookie')); }
  assert.ok(!vary.includes('x-attacker'));
  assert.equal(response.headers['cache-control'], 'private, no-store');
  assert.equal(response.headers['cdn-cache-control'], 'no-store');
  assert.equal(response.headers['cloudflare-cdn-cache-control'], 'no-store');
}
