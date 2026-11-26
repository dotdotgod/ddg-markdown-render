import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { ownedProcess, runOwned } from './nuxt.process.mjs';
import { environment, start, audit } from './axum.runtime.mjs';
import { verify } from './axum.assertions.mjs';
const root=new URL('../',import.meta.url),name='ddg-markdown-render-axum',version='0.1.0-alpha.0';
const upstream='https://github.com/rust-lang/crates.io-index';
// Test-only STATIC file registry. This does not implement or proxy the Axum application server.
const server=`import functools,http.server,sys\nh=functools.partial(http.server.SimpleHTTPRequestHandler,directory=sys.argv[1])\nwith http.server.ThreadingHTTPServer(('127.0.0.1',0),h) as s:\n print('REGISTRY http://127.0.0.1:'+str(s.server_address[1]),flush=True)\n s.serve_forever()\n`;
test('Axum actual .crate fresh sparse registry consumer debug/release',{timeout:360000},async t=>{
  const temporary=await mkdtemp(join(tmpdir(),'ddg-axum-package-')),cleanup=[()=>rm(temporary,{recursive:true,force:true})];
  t.after(async()=>{for(const stop of cleanup.reverse())await stop();});
  const env=await environment(join(temporary,'build')),library=join(temporary,'source');
  await cp(new URL('packages/axum/',root),library,{recursive:true,filter:p=>basename(p)!=='target'});
  await runOwned('cargo',['package','--list','--locked'],{cwd:library,env,signal:t.signal});
  // Isolated source copy, no Git metadata: no commit/staging or publish action is needed.
  await runOwned('cargo',['package','--locked','--offline'],{cwd:library,env,signal:t.signal});
  const artifact=join(env.CARGO_TARGET_DIR,'package',name+'-'+version+'.crate'),archive=await readFile(artifact);
  const checksum=createHash('sha256').update(archive).digest('hex'),prefix=name+'-'+version+'/';
  const files=(await runOwned('tar',['-tzf',artifact],{env,signal:t.signal})).stdout.trim().split('\n');
  const expected=['Cargo.lock','Cargo.toml','Cargo.toml.orig','LICENSE','README.md','src/lib.rs','src/negotiate.rs','src/response.rs'].map(x=>prefix+x);
  assert.deepEqual(files.sort(),expected.sort());assert.equal(new Set(files).size,expected.length);
  const normalized=(await runOwned('tar',['-xOzf',artifact,prefix+'Cargo.toml'],{env,signal:t.signal})).stdout;
  assert.match(normalized,/rust-version = "1.99.1"/);assert.match(normalized,/publish = false/);assert.ok(!normalized.includes('repository ='));
  assert.ok(!/^path\s*=/m.test(normalized.slice(normalized.indexOf('[dependencies.'))));
  assert.equal((await runOwned('tar',['-xOzf',artifact,prefix+'LICENSE'],{env,signal:t.signal})).stdout,await readFile(new URL('LICENSE',root),'utf8'));
  const metadata=JSON.parse((await runOwned('cargo',['metadata','--format-version','1','--locked'],{cwd:library,env,signal:t.signal})).stdout);
  const packageMetadata=metadata.packages.find(p=>p.name===name);
  const registry=join(temporary,'registry');await mkdir(registry);
  const registryProcess=ownedProcess('python3',['-u','-c',server,registry],{env});cleanup.push(registryProcess.stop);
  let base;
  for(let i=0;i<100;i++){if(registryProcess.error())throw registryProcess.error();if(registryProcess.child.exitCode!==null)throw new Error(registryProcess.output());base=/REGISTRY (http:\/\/127\.0\.0\.1:\d+)/.exec(registryProcess.output())?.[1];if(base)break;await delay(50,undefined,{signal:t.signal});}
  assert.ok(base);const sparse='sparse+'+base+'/';
  await writeFile(join(registry,'config.json'),JSON.stringify({dl:base+'/api/v1/crates'}));
  const download=join(registry,'api/v1/crates',name,version);await mkdir(download,{recursive:true});await writeFile(join(download,'download'),archive);
  const index=join(registry,name.slice(0,2),name.slice(2,4));await mkdir(index,{recursive:true});
  const deps=packageMetadata.dependencies.map(d=>({name:d.rename??d.name,req:d.req,features:d.features,optional:d.optional,default_features:d.uses_default_features,target:d.target,kind:d.kind??'normal',registry:upstream,...(d.rename?{package:d.name}:{})}));
  await writeFile(join(index,name),JSON.stringify({name,vers:version,deps,cksum:checksum,features:packageMetadata.features,yanked:false,links:null,rust_version:'1.99.1'})+'\n');
  const consumer=join(temporary,'consumer');await cp(new URL('examples/axum/',root),consumer,{recursive:true,filter:p=>!['target','Cargo.lock'].includes(basename(p))});
  const manifest=(await readFile(join(consumer,'Cargo.toml'),'utf8')).replace('ddg-markdown-render-axum = { path = "../../packages/axum", version = "=0.1.0-alpha.0" }','ddg-markdown-render-axum = { registry = "local", version = "=0.1.0-alpha.0" }');
  assert.ok(!manifest.includes('path =')&&!manifest.includes('[patch]'));await writeFile(join(consumer,'Cargo.toml'),manifest);
  const fresh=await environment(join(temporary,'independent'),true);assert.deepEqual(await readdir(fresh.CARGO_HOME),[]);
  await writeFile(join(fresh.CARGO_HOME,'config.toml'),'[registries.local]\nindex = '+JSON.stringify(sparse)+'\n');
  await runOwned('cargo',['fetch'],{cwd:consumer,env:fresh,signal:t.signal,timeout:180000});
  const resolved=JSON.parse((await runOwned('cargo',['metadata','--format-version','1','--locked'],{cwd:consumer,env:fresh,signal:t.signal})).stdout);
  const installed=resolved.packages.find(p=>p.name===name);assert.equal(installed.source,sparse);assert.equal(installed.version,version);
  assert.ok((await realpath(installed.manifest_path)).startsWith(await realpath(fresh.CARGO_HOME)));assert.equal((await lstat(installed.manifest_path)).isSymbolicLink(),false);
  for(const d of installed.dependencies)assert.equal(d.source,'registry+'+upstream);
  const cached=(await readdir(join(fresh.CARGO_HOME,'registry/cache'))).find(x=>x.startsWith('127.0.0.1-'));assert.ok(cached);
  assert.equal(createHash('sha256').update(await readFile(join(fresh.CARGO_HOME,'registry/cache',cached,name+'-'+version+'.crate'))).digest('hex'),checksum);
  for(const mode of ['debug','release']){
    await runOwned('cargo',['build','--locked',...(mode==='release'?['--release']:[])],{cwd:consumer,env:fresh,signal:t.signal,timeout:180000});
    await t.test('independent '+mode,async nested=>verify(nested,await start(t,consumer,fresh,mode,cleanup)));
  }
  await runOwned('cargo',['clippy','--locked','--all-targets','--','-D','warnings'],{cwd:consumer,env:fresh,signal:t.signal});
  await t.test('independent required graph audit',nested=>audit(nested,consumer,fresh,'Independent consumer'));
  t.diagnostic('Exact8-file crate SHA256='+checksum+'; fresh sparse-registry exact version/checksum/compile/debug+release full HTTP, no path/patch/source replacement. Public crates.io publication/restore deferred.');
});
