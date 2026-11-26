import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { prepare, start, audit } from './axum.runtime.mjs';
import { verify } from './axum.assertions.mjs';
test('Axum native debug/release HTTP and exact dependency audits',{timeout:300000},async t=>{
  const temporary=await mkdtemp(join(tmpdir(),'ddg-axum-http-')),cleanup=[()=>rm(temporary,{recursive:true,force:true})];
  t.after(async()=>{for(const stop of cleanup.reverse())await stop();});
  const built=await prepare(t,temporary);
  for(const mode of ['debug','release']){
    await runOwned('cargo',['build','--locked',...(mode==='release'?['--release']:[])],{cwd:built.app,env:built.env,signal:t.signal,timeout:180000});
    await t.test(mode,async nested=>verify(nested,await start(t,built.app,built.env,mode,cleanup)));
  }
  await t.test('library lock graph audit including dev dependencies',nested=>audit(nested,built.library,built.env,'Library lock (includes dev)'));
  await t.test('host graph audit',nested=>audit(nested,built.app,built.env,'Host'));
});
