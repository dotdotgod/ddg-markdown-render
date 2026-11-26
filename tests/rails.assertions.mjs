import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { wire, rawHead } from './rails.runtime.mjs';
const fixtures=JSON.parse(await readFile(new URL('fixtures/http/accept.json',import.meta.url),'utf8'));
function cookies(r) {
  const list=r.headers['set-cookie'];assert.equal(list.length,2);
  assert.ok(list[0].startsWith('example=1;')&&/httponly/i.test(list[0]));
  assert.ok(list[1].startsWith('second=2;')&&/expires=Wed, 01 Jan 2031 00:00:00 GMT/i.test(list[1])&&/httponly/i.test(list[1]));
}
function policy(r,wildcard=false) {
  const fields=r.headers.vary?.toLowerCase().split(',').map(x=>x.trim());assert.ok(fields);
  assert.equal(fields.length,new Set(fields).size);
  assert.deepEqual([...fields].sort(),wildcard?['*']:['accept','cookie','origin','x-example']);
  assert.equal(r.headers['cache-control'],'private, no-store');assert.equal(r.headers['cdn-cache-control'],'no-store');assert.equal(r.headers['cloudflare-cdn-cache-control'],'no-store');
  assert.equal(r.headers.etag,undefined);assert.equal(r.headers['last-modified'],undefined);assert.ok(!r.body.includes('SECRET'));
}
export async function verify(t,base) {
  await t.test('all38 raw fixtures and duplicate Accept fields',async nested=>{
    for(const f of fixtures)await nested.test(f.name,async()=>{
      const r=await wire(base,f.hasMarkdown?'/':'/html-only',f.accept);policy(r);
      assert.equal(r.status,typeof f.expected==='number'?f.expected:200,f.name);
      if(typeof f.expected==='string')assert.equal(r.headers['content-type'],'text/'+f.expected+'; charset=utf-8');
      else assert.equal(r.headers['x-loads'],'0');
    });
    const r=await wire(base,'/','text/html;q=0.5','GET',{aCcEpT:'text/markdown'});assert.equal(r.status,200);assert.match(r.headers['content-type'],/^text\/markdown/);
  });
  await t.test('same URL explicit data, native ERB/layout, query and dynamic formats',async()=>{
    for(const path of ['/','/posts/hello-world','/account','/host-account','/wildcard'])for(const accept of ['text/html','text/markdown']) {
      const r=await wire(base,path+'?q='+encodeURIComponent('[x](javascript:alert(1)) 한글é'),accept,'GET',{'X-Example-User':'alice',Vary:'X-Attacker'});
      assert.equal(r.status,200,path);policy(r,path==='/wildcard');assert.equal(r.headers['x-loads'],'1');assert.equal(r.headers['x-html'],accept==='text/html'?'1':'0');assert.equal(r.headers['x-layout'],accept==='text/html'?'1':'0');
      cookies(r);assert.ok(r.body.includes('한글é'));
      assert.ok(accept==='text/html'?r.body.includes('Existing host layout'):r.body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
    }
    for(const [path,present,value] of [['/posts/x',false,null],['/posts/x?format=json',true,'json'],['/posts/x?format=',true,''],['/posts/x.json?format=xml',true,'json'],['/posts/x?format[]=json',true,['json']],['/posts/x?format[a]=json',true,{a:'json'}]])for(const accept of ['text/html','text/markdown','broken']) {
      const r=await wire(base,path,accept);assert.equal(r.status,accept==='broken'?400:200,path);policy(r);
      assert.deepEqual(JSON.parse(r.headers['x-before-format']),{present,value,id:'x'});assert.equal(r.headers['x-native-format'],'text/html');
    }
    assert.match((await wire(base,'/','text/markdown','GET',{'Content-Type':'text/html','User-Agent':'browser'})).headers['content-type'],/^text\/markdown/);
  });
  await t.test('native before_action/resource/extra gates, rescue and generic error application',async()=>{
    for(const path of ['/account','/host-account'])for(const accept of ['text/html','text/markdown','broken','',' \t ']) {
      const r=await wire(base,path,accept);assert.equal(r.status,401);policy(r);assert.equal(r.headers['x-loads'],'0');assert.equal(r.headers['x-gates'],'0');assert.equal(r.headers['www-authenticate'],'Example realm="local-demo"');
      const denied=await wire(base,path,accept,'GET',{'X-Example-User':'alice','X-Example-Resource':'deny'});assert.equal(denied.status,403);policy(denied);assert.equal(denied.headers['x-loads'],'0');
    }
    for(const accept of ['text/html','text/markdown'])for(const [query,status] of [['gate_deny',403],['gate_throw',500]]) {
      const r=await wire(base,'/account?'+query+'=1',accept,'GET',{'X-Example-User':'alice'});assert.equal(r.status,status);policy(r);assert.equal(r.headers['x-loads'],'0');
    }
    assert.equal((await wire(base,'/host-account?gate_deny=1','text/markdown','GET',{'X-Example-User':'alice'})).status,200);
  });
  await t.test('GET/HEAD200/400/401/403/404/406/418/500/302 header cookie parity',async()=>{
    for(const [path,accept,headers,status]of [['/','text/html',{},200],['/','text/markdown',{},200],['/','',{},200],['/html-only','text/markdown',{},406],['/account','broken',{},401],['/account?gate_deny=1','text/markdown',{'X-Example-User':'alice'},403],['/missing','text/html',{},404],['/host-error','text/html',{},418],['/error','text/html',{},500],['/?before_throw=1','text/html',{},500],['/?before_missing=1','text/html',{},404],['/?load_throw=1','text/markdown',{},500],['/?render_throw=1','text/markdown',{},500],['/account','text/markdown',{'X-Example-User':'alice','X-Example-Login':'redirect'},302]]) {
      const a=await wire(base,path,accept,'GET',headers),b=await wire(base,path,accept,'HEAD',headers);assert.equal(a.status,status,path);assert.equal(b.status,status);assert.equal(b.bytes,0);policy(a);policy(b);
      for(const key of ['content-type','vary','cache-control','cdn-cache-control','cloudflare-cdn-cache-control','www-authenticate','set-cookie','location','x-loads','x-html'])assert.deepEqual(b.headers[key],a.headers[key],path+':'+key);
    }
  });
  await t.test('conditional validators yield full selected response; direct Accept and host fresh_when limits',async()=>{
    const a=await wire(base,'/','text/html');policy(a);
    const b=await wire(base,'/','text/markdown','GET',{'If-None-Match':'W/"anything"','If-Modified-Since':'Wed, 01 Jan 2031 00:00:00 GMT'});assert.equal(b.status,200);policy(b);assert.ok(b.body.startsWith('# '));
    const supported=await wire(base,'/direct-accepts','text/html');assert.equal(supported.status,401);assert.equal(supported.headers['x-loads'],'0');
    const r=await wire(base,'/direct-accepts','broken');assert.equal(r.status,406);assert.equal(r.headers['x-loads'],'0');assert.equal(r.headers['www-authenticate'],undefined);
    // Replay the ACTUAL native validator, not a guessed hash or permissive status expectation.
    const first=await wire(base,'/fresh','text/html');assert.equal(first.status,200);assert.equal(first.headers['x-loads'],'1');assert.ok(first.headers['x-host-validator']);
    const fresh=await wire(base,'/fresh','text/html','GET',{'If-None-Match':first.headers['x-host-validator']});
    assert.equal(fresh.status,304);assert.equal(fresh.bytes,0);assert.equal(fresh.headers['x-loads'],'0');policy(fresh);
  });
  await t.test('concurrent identity isolation and ordinary unregistered/API/assets/nonread',async()=>{
    await Promise.all(Array.from({length:16},async(_,i)=>{const user=i%2?'alice':'bob',r=await wire(base,'/account',i%3?'text/markdown':'text/html','GET',{'X-Example-User':user});assert.equal(r.status,200);assert.equal(r.headers['x-loads'],'1');assert.ok(r.body.includes(user+' document'));assert.ok(!r.body.includes((user==='alice'?'bob':'alice')+' document'));}));
    for(const path of ['/unregistered','/api/echo','/robots.txt']){const r=await wire(base,path,'text/html');assert.equal(r.status,200);assert.equal(r.headers['cdn-cache-control'],undefined);}
    const file=await wire(base,'/file','text/html');assert.equal(file.status,200);assert.equal(file.body,'Native file 한글é\n');policy(file);
    for(const [path,accept] of [['/','text/html'],['/','text/markdown'],['/',''],['/account','broken'],['/error','text/html'],['/file','text/html']])await rawHead(base,path,accept);
    const post=await wire(base,'/?format=json','text/html','POST');assert.ok([422,403].includes(post.status),'host forgery protection retained');assert.equal(post.headers['cdn-cache-control'],undefined);
  });
  await t.test('incremental body delivery and committed producer failure never append error response',async()=>{
    const chunks=await new Promise((resolve,reject)=>{const parts=[];const req=request(base+'/stream',res=>{res.on('data',b=>parts.push({at:Date.now(),body:b.toString()}));res.on('error',reject);res.on('end',()=>resolve(parts));});req.on('error',reject);req.end();});
    assert.equal(chunks.map(x=>x.body).join(''),'onetwo');assert.ok(chunks.length>=2);assert.ok(chunks.at(-1).at-chunks[0].at>=200);
    const head=await wire(base,'/stream','text/html','HEAD');assert.equal(head.bytes,0);policy(head);
    const broken=await new Promise((resolve,reject)=>{const req=request(base+'/stream-error',res=>{let body='';res.on('data',b=>body+=b);res.on('aborted',()=>resolve({status:res.statusCode,headers:res.headers,body}));res.on('error',e=>{if(!res.aborted)reject(e);});res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});req.on('error',reject);req.end();});
    assert.equal(broken.status,200);assert.ok(broken.body.startsWith('one'));assert.ok(!broken.body.includes('SECRET'));assert.ok(!broken.body.includes('Internal Server Error'));
  });
}
