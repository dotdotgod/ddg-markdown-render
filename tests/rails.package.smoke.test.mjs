import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { environment, start } from './rails.runtime.mjs';
import { verify } from './rails.assertions.mjs';
const root=new URL('../',import.meta.url),name='dotdotgod-markdown-render-rails',version='0.1.0.alpha.0';
function auditReport(stdout) {
  const line=stdout.trim().split('\n').findLast(x=>x.startsWith('{'));
  assert.ok(line,stdout);const report=JSON.parse(line);assert.ok(Array.isArray(report.results));assert.equal(report.results.length,0,JSON.stringify(report));
}
test('Rails built gem independent GEM_HOME install and native production host',{timeout:300000},async t=>{
  const temporary=await mkdtemp(join(tmpdir(),'ddg-rails-package-')),cleanup=[()=>rm(temporary,{recursive:true,force:true})];
  t.after(async()=>{for(const stop of cleanup.reverse())await stop();});
  const source=join(temporary,'source'),consumer=join(temporary,'consumer'),gemHome=join(temporary,'gems');
  await cp(new URL('packages/rails/',root),source,{recursive:true,filter:p=>!['.bundle','pkg','vendor'].includes(basename(p))&&!basename(p).endsWith('.gem')});
  const env=await environment(temporary);const artifact=join(temporary,'inspected.gem');
  await runOwned('gem',['build',name+'.gemspec','--output',artifact],{cwd:source,env,signal:t.signal});
  const metadata=JSON.parse((await runOwned('ruby',['-rjson','-rrubygems/package','-e',"p=Gem::Package.new(ARGV[0]);s=p.spec;puts JSON.generate({name:s.name,version:s.version.to_s,files:s.files,contents:p.contents,license:s.licenses,push:s.metadata['allowed_push_host'],dependencies:s.runtime_dependencies.map{|d|[d.name,d.requirement.to_s]}})",artifact],{env,signal:t.signal})).stdout);
  assert.equal(metadata.name,name);assert.equal(metadata.version,version);assert.deepEqual(metadata.license,['Apache-2.0']);assert.equal(metadata.push,'https://rubygems.org');
  const expected=['LICENSE','README.md','lib/dotdotgod/markdown_render.rb',...['negotiation','policy','controller'].map(n=>'lib/dotdotgod/markdown_render/'+n+'.rb')].sort();
  assert.deepEqual(metadata.files.sort(),expected);assert.deepEqual(metadata.contents.sort(),expected);assert.equal(new Set(metadata.contents).size,expected.length);assert.deepEqual(metadata.dependencies.map(x=>x[0]).sort(),['actionpack','activesupport','rack','railties']);
  // Ordinary gem installation resolves runtime dependencies; no --ignore-dependencies or path/git override.
  const isolated=await environment(join(temporary,'independent'),gemHome);
  await runOwned('gem',['install',artifact,'--no-document'],{env:isolated,signal:t.signal,timeout:180000});
  await runOwned('gem',['install','bundler','--version','4.0.23','--no-document'],{env:isolated,signal:t.signal});
  const inspect=JSON.parse((await runOwned('ruby',['-rjson','-e',"require 'dotdotgod/markdown_render';s=Gem.loaded_specs['dotdotgod-markdown-render-rails'];puts JSON.generate({root:s.full_gem_path,source:$LOADED_FEATURES.find{|f|f.end_with?('/dotdotgod/markdown_render.rb')},version:Dotdotgod::MarkdownRender::VERSION,dependencies:Gem.loaded_specs.keys})"],{env:isolated,signal:t.signal})).stdout);
  const installed=await realpath(join(gemHome,'gems',name+'-'+version));assert.equal(await realpath(inspect.root),installed);assert.equal(await realpath(inspect.source),join(installed,'lib/dotdotgod/markdown_render.rb'));assert.equal(inspect.version,version);
  assert.equal(await readFile(join(installed,'LICENSE'),'utf8'),await readFile(new URL('LICENSE',root),'utf8'));
  const required=join(temporary,'required');await mkdir(required);
  await writeFile(join(required,'Gemfile'),'source "https://rubygems.org"\nruby "3.4.12"\ngem "'+name+'", "='+version+'"\n');
  await runOwned('bundle',['install'],{cwd:required,env:isolated,signal:t.signal});
  // Ruby's bundled default json can satisfy unconstrained Rails dependencies despite an advisory.
  // Normal dependency update selects the patched registry release; never ignore audit findings.
  await runOwned('bundle',['update','json'],{cwd:required,env:isolated,signal:t.signal});
  const scannerEnv={...isolated,GEM_PATH:gemHome+':'+env.GEM_HOME};
  const requiredAudit=await runOwned('bundle-audit',['check','--update','--format','json'],{cwd:required,env:scannerEnv,signal:t.signal});auditReport(requiredAudit.stdout);
  t.diagnostic('Required installed gem + Rails component graph audit: zero advisory results; Puma/example test tools absent');
  await cp(new URL('examples/rails/',root),consumer,{recursive:true,filter:p=>!['.bundle','log','tmp','Gemfile.lock'].includes(basename(p))});
  await mkdir(join(consumer,'log'),{recursive:true});await mkdir(join(consumer,'tmp'),{recursive:true});
  const manifest=(await readFile(join(consumer,'Gemfile'),'utf8')).replace('gem "'+name+'", path: "../../packages/rails"','gem "'+name+'", "='+version+'"');
  assert.ok(!manifest.includes('path:'));await writeFile(join(consumer,'Gemfile'),manifest);
  await runOwned('bundle',['install'],{cwd:consumer,env:isolated,signal:t.signal,timeout:120000});
  await runOwned('bundle',['update','json'],{cwd:consumer,env:isolated,signal:t.signal});
  const lock=await readFile(join(consumer,'Gemfile.lock'),'utf8');assert.ok(!lock.includes('PATH\n')&&!lock.includes('GIT\n'));assert.ok(lock.includes(name+' ('+version+')'));
  const reflected=await runOwned('bundle',['exec','ruby','-e',"require 'dotdotgod/markdown_render';puts Gem.loaded_specs['dotdotgod-markdown-render-rails'].full_gem_path"],{cwd:consumer,env:isolated,signal:t.signal});assert.equal(await realpath(reflected.stdout.trim()),installed);
  const audit=await runOwned('bundle-audit',['check','--format','json'],{cwd:consumer,env:scannerEnv,signal:t.signal});auditReport(audit.stdout);
  await verify(t,await start(t,consumer,isolated,'production',cleanup));
  t.diagnostic('Gem '+expected.length+' files SHA256='+createHash('sha256').update(await readFile(artifact)).digest('hex')+'; fresh installed gem production full HTTP matrix passed, no path/git/source fallback');
});
