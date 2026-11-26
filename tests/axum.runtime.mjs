import assert from 'node:assert/strict';
import { cp, mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createConnection } from 'node:net';
import { ownedProcess, runOwned } from './nuxt.process.mjs';
export { wire } from './go.runtime.mjs';
const root = new URL('../', import.meta.url);
export async function environment(temporary, fresh = false) {
  assert.ok(process.env.RUSTUP_HOME && process.env.CARGO_HOME, 'Activate the approved temporary Rust environment');
  const env = Object.fromEntries(['PATH', 'SYSTEMROOT', 'RUSTUP_HOME'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  Object.assign(env, { HOME: join(temporary, 'home'), TMPDIR: join(temporary, 'tmp'), CARGO_HOME: fresh ? join(temporary, 'cargo') : process.env.CARGO_HOME, CARGO_TARGET_DIR: join(temporary, 'target'), RUSTUP_TOOLCHAIN: '1.99.1' });
  for (const key of ['HOME', 'TMPDIR', 'CARGO_HOME']) await mkdir(env[key], { recursive: true });
  return env;
}
export async function prepare(t, temporary) {
  const env = await environment(temporary), app = join(temporary, 'examples/axum'), library = join(temporary, 'packages/axum');
  const filter = path => basename(path) !== 'target' && !basename(path).startsWith('.env');
  await cp(new URL('packages/axum/', root), library, { recursive: true, filter });
  await cp(new URL('examples/axum/', root), app, { recursive: true, filter });
  await cp(new URL('tests/fixtures/', root), join(temporary, 'tests/fixtures'), { recursive: true });
  return { env, app, library };
}
export async function start(t, app, env, mode, cleanup) {
  const child = ownedProcess(join(env.CARGO_TARGET_DIR, mode, 'ddg-local-axum-example'), [], { cwd: app, env });
  cleanup.push(child.stop);
  for (let i = 0; i < 200; i++) {
    t.signal.throwIfAborted(); if (child.error()) throw child.error();
    if (child.child.exitCode !== null) throw new Error(child.output());
    const base = /LISTEN (http:\/\/127\.0\.0\.1:\d+)/.exec(child.output())?.[1];
    if (base) return base;
    await delay(50, undefined, { signal: t.signal });
  }
  assert.fail(child.output());
}
export async function rawHead(base, path, accept) {
  const url = new URL(base);
  const data = await new Promise((resolve, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port: Number(url.port) }), chunks = [];
    socket.setTimeout(10000, () => socket.destroy(new Error('HEAD timeout')));
    socket.on('connect', () => socket.write('HEAD ' + path + ' HTTP/1.1\r\nHost: ' + url.host + '\r\nConnection: close\r\nAccept: ' + accept + '\r\n\r\n'));
    socket.on('data', b => chunks.push(b)); socket.on('error', reject); socket.on('end', () => resolve(Buffer.concat(chunks)));
  });
  const boundary = data.indexOf('\r\n\r\n'); assert.ok(boundary >= 0); assert.equal(data.length - boundary - 4, 0, 'literal HEAD wire bytes');
}
export function validateAuditReport(report) {
  assert.ok(report && typeof report === 'object' && !Array.isArray(report));
  assert.ok(!('error' in report) && !('errors' in report), 'audit error response');
  assert.equal(report.vulnerabilities.found, false); assert.equal(report.vulnerabilities.count, 0);
  assert.deepEqual(report.vulnerabilities.list, []); assert.deepEqual(report.warnings, {});
  assert.ok(Number.isInteger(report.lockfile['dependency-count']) && report.lockfile['dependency-count'] > 0);
  assert.ok(typeof report.database['last-commit'] === 'string' && report.database['last-commit'].length > 0);
}
export async function audit(t, cwd, env, label) {
  const executable = process.env.DDG_CARGO_AUDIT ?? 'cargo-audit';
  const { stdout } = await runOwned(executable, ['audit', '--json'], { cwd, env, signal: t.signal, timeout: 120000 });
  const report = JSON.parse(stdout); validateAuditReport(report);
  t.diagnostic(label + ' audit: ' + report.lockfile['dependency-count'] + ' lock entries, zero vulnerabilities/warnings; DB=' + report.database['last-commit']);
}
