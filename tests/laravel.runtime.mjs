import assert from 'node:assert/strict';
import { cp, mkdir, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { createServer, createConnection } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { ownedProcess, runOwned } from './nuxt.process.mjs';
export { wire } from './go.runtime.mjs';
const root = new URL('../', import.meta.url);
export async function environment(temporary) {
  const env = Object.fromEntries(['PATH', 'SYSTEMROOT'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  Object.assign(env, { HOME: join(temporary, 'home'), TMPDIR: join(temporary, 'tmp'), COMPOSER_HOME: join(temporary, 'composer-home'), COMPOSER_CACHE_DIR: join(temporary, 'composer-cache'), APP_ENV: 'production', APP_DEBUG: 'false' });
  for (const key of ['HOME', 'TMPDIR', 'COMPOSER_HOME', 'COMPOSER_CACHE_DIR']) await mkdir(env[key], { recursive: true });
  return env;
}
export async function prepare(t, temporary) {
  const app = join(temporary, 'examples/laravel'), library = join(temporary, 'packages/laravel');
  const filter = path => !['vendor', 'cache', 'storage'].includes(basename(path)) && !basename(path).startsWith('.env');
  await cp(new URL('examples/laravel/', root), app, { recursive: true, filter });
  await cp(new URL('packages/laravel/', root), library, { recursive: true, filter });
  await directories(app);
  const env = await environment(temporary);
  await runOwned('composer', ['install', '--no-interaction', '--prefer-dist'], { cwd: app, env, signal: t.signal });
  await runOwned('composer', ['validate', '--strict'], { cwd: app, env, signal: t.signal });
  await runOwned('php', ['artisan', 'config:cache'], { cwd: app, env, signal: t.signal });
  return { app, library, env };
}
export async function directories(app) {
  for (const path of ['bootstrap/cache', 'storage/framework/views', 'storage/logs']) await mkdir(join(app, path), { recursive: true });
  await writeFile(join(app, 'storage/fixture.txt'), 'file fixture 한글é\n');
}
async function port() { const s = createServer(); await new Promise(r => s.listen(0, '127.0.0.1', r)); const p = s.address().port; await new Promise(r => s.close(r)); return p; }
export async function start(t, app, env, mode, cleanup) {
  const listen = await port(), processes = [];
  const spawn = (command, args, cwd = join(app, 'public')) => { const p = ownedProcess(command, args, { cwd, env }); processes.push(p); cleanup.push(p.stop); };
  if (mode === 'builtin') spawn('php', ['-S', '127.0.0.1:' + listen, join(app, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')]);
  else {
    const fcgi = await port();
    const config = `ServerRoot "${app}"
DefaultRuntimeDir "${app}"
Mutex file:${app} default
PidFile "${app}/httpd.pid"
Listen 127.0.0.1:${listen}
ServerName 127.0.0.1
LoadModule mpm_event_module /usr/libexec/apache2/mod_mpm_event.so
LoadModule unixd_module /usr/libexec/apache2/mod_unixd.so
LoadModule authz_core_module /usr/libexec/apache2/mod_authz_core.so
LoadModule proxy_module /usr/libexec/apache2/mod_proxy.so
LoadModule proxy_fcgi_module /usr/libexec/apache2/mod_proxy_fcgi.so
DocumentRoot "${app}/public"
ErrorLog "${app}/apache-error.log"
<Directory "${app}/public">
Require all granted
</Directory>
ProxyPassMatch "^/(?!robots\\.txt$)(.*)$" "fcgi://127.0.0.1:${fcgi}${app}/public/index.php" flushpackets=on
`;
    await writeFile(join(app, 'httpd.conf'), config);
    await writeFile(join(app, 'php-fpm.conf'), `[global]\npid=${app}/php-fpm.pid\nerror_log=${app}/php-fpm.log\ndaemonize=no\n[example]\nlisten=127.0.0.1:${fcgi}\npm=static\npm.max_children=2\ncatch_workers_output=yes\nclear_env=yes\nchdir=${app}/public\n`);
    await runOwned('/usr/sbin/httpd', ['-t', '-f', join(app, 'httpd.conf')], { env, signal: t.signal });
    await runOwned('php-fpm', ['-t', '-y', join(app, 'php-fpm.conf')], { env, signal: t.signal });
    spawn('php-fpm', ['-F', '-y', join(app, 'php-fpm.conf')]); spawn('/usr/sbin/httpd', ['-f', join(app, 'httpd.conf'), '-DFOREGROUND']);
  }
  const base = 'http://127.0.0.1:' + listen;
  for (let i = 0; i < 100; i++) {
    for (const p of processes) { if (p.error()) throw p.error(); if (p.child.exitCode !== null) throw new Error(p.output()); }
    try { if ((await fetch(base + '/api/health', { signal: AbortSignal.timeout(1000) })).ok) return base; } catch {}
    await delay(100, undefined, { signal: t.signal });
  }
  assert.fail(processes.map(p => p.output()).join('\n'));
}
export async function rawHead(base, path, accept, headers = {}) {
  const url = new URL(base);
  const data = await new Promise((resolve, reject) => {
    const s = createConnection({ host: '127.0.0.1', port: Number(url.port) }), chunks = [];
    s.setTimeout(10000, () => s.destroy(new Error('HEAD timeout')));
    s.on('connect', () => s.end('HEAD ' + path + ' HTTP/1.1\r\nHost: ' + url.host + '\r\nConnection: close\r\nAccept: ' + accept + '\r\n' + Object.entries(headers).map(([name, value]) => name + ': ' + value + '\r\n').join('') + '\r\n'));
    s.on('data', c => chunks.push(c)); s.on('error', reject); s.on('end', () => resolve(Buffer.concat(chunks)));
  });
  const split = data.indexOf('\r\n\r\n'); assert.ok(split >= 0); assert.equal(data.length - split - 4, 0, 'literal HEAD wire body bytes');
}
