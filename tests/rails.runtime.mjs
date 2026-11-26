import assert from 'node:assert/strict';
import { cp, mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createConnection } from 'node:net';
import { ownedProcess, runOwned } from './nuxt.process.mjs';
export { wire } from './go.runtime.mjs';
const root = new URL('../', import.meta.url);
export async function environment(temporary, gems = process.env.GEM_HOME) {
  assert.ok(gems, 'Activate approved Ruby/GEM_HOME first');
  const env = Object.fromEntries(['PATH', 'SYSTEMROOT'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  Object.assign(env, { HOME: join(temporary, 'home'), TMPDIR: join(temporary, 'tmp'), GEM_HOME: gems, GEM_PATH: gems, BUNDLE_USER_HOME: join(temporary, 'bundle-user'), BUNDLE_APP_CONFIG: join(temporary, 'bundle-config'), BUNDLE_DISABLE_SHARED_GEMS: 'false' });
  for (const key of ['HOME','TMPDIR','BUNDLE_USER_HOME','BUNDLE_APP_CONFIG']) await mkdir(env[key], { recursive: true });
  return env;
}
export async function prepare(t, temporary) {
  const app = join(temporary, 'examples/rails'), library = join(temporary, 'packages/rails');
  const filter = path => !['log','tmp','.bundle','pkg','vendor'].includes(basename(path)) && !basename(path).endsWith('.gem');
  await cp(new URL('examples/rails/', root), app, { recursive: true, filter });
  await cp(new URL('packages/rails/', root), library, { recursive: true, filter });
  const env = await environment(temporary);
  await mkdir(join(app,'log'),{ recursive:true }); await mkdir(join(app,'tmp'),{ recursive:true });
  await runOwned('bundle',['install'],{ cwd:app,env,signal:t.signal });
  return { app, library, env };
}
export async function rawHead(base, path, accept, headers = {}) {
  const url = new URL(base);
  const bytes = await new Promise((resolve,reject) => {
    const socket=createConnection({host:url.hostname,port:Number(url.port)}),chunks=[];
    socket.setTimeout(10000,()=>socket.destroy(new Error('raw HEAD timeout')));
    socket.on('connect',()=>socket.end('HEAD '+path+' HTTP/1.1\r\nHost: '+url.host+'\r\nConnection: close\r\n'+(accept===null?'':'Accept: '+accept+'\r\n')+Object.entries(headers).map(([k,v])=>k+': '+v+'\r\n').join('')+'\r\n'));
    socket.on('data',b=>chunks.push(b));socket.on('error',reject);socket.on('end',()=>resolve(Buffer.concat(chunks)));
  });
  const end=bytes.indexOf('\r\n\r\n');assert.ok(end>=0);assert.equal(bytes.length-end-4,0,'literal HEAD body bytes');
}
export async function start(t, app, env, mode, cleanup) {
  const process = ownedProcess('bundle',['exec','puma','-C','config/puma.rb','config.ru'],{ cwd:app,env:{...env,RAILS_ENV:mode,RACK_ENV:mode} });
  cleanup.push(process.stop);
  for(let i=0;i<200;i++) {
    t.signal.throwIfAborted(); if(process.error())throw process.error(); if(process.child.exitCode!==null)throw new Error(process.output());
    const base=/Listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(process.output())?.[1];
    if(base)return base;
    await delay(100,undefined,{signal:t.signal});
  }
  assert.fail(process.output());
}
