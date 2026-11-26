import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { ownedProcess } from './nuxt.process.mjs';

export function wire(base, path, accept = 'text/markdown', method = 'GET', headers = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest(base + path, { method, headers: ['Host', new URL(base).host, ...(accept === null ? [] : ['Accept', accept]), ...Object.entries(headers).flat()], timeout: 10000 }, incoming => {
      const chunks = []; incoming.on('data', value => chunks.push(value)); incoming.on('error', reject);
      incoming.on('end', () => resolve({ status: incoming.statusCode, headers: incoming.headers, body: Buffer.concat(chunks).toString(), bytes: Buffer.concat(chunks).length }));
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('HTTP timeout'))); req.end();
  });
}
export async function start(t, command, args, cwd, env) {
  const child = ownedProcess(command, args, { cwd, env });
  t.after(child.stop);
  for (let attempt = 0; attempt < 200; attempt++) {
    if (child.error()) throw child.error();
    if (child.child.exitCode !== null) throw new Error(child.output());
    const base = /Listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(child.output())?.[1];
    if (base) return base;
    await delay(100, undefined, { signal: t.signal });
  }
  assert.fail(child.output());
}
