import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { prepare, start } from './rails.runtime.mjs';
import { verify } from './rails.assertions.mjs';
for(const mode of ['development','production'])test('Rails native Puma '+mode,{timeout:180000},async t=>{
  const temporary=await mkdtemp(join(tmpdir(),'ddg-rails-http-')),cleanup=[()=>rm(temporary,{recursive:true,force:true})];
  t.after(async()=>{for(const stop of cleanup.reverse())await stop();});
  const built=await prepare(t,temporary);
  await verify(t,await start(t,built.app,built.env,mode,cleanup));
});
