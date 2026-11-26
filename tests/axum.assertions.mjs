import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { wire, rawHead } from './axum.runtime.mjs';
const fixtures=JSON.parse(await readFile(new URL('fixtures/http/accept.json',import.meta.url),'utf8'));
function policy(r,wildcard=false){
  const fields=r.headers.vary?.toLowerCase().split(',').map(x=>x.trim());assert.ok(fields);assert.equal(new Set(fields).size,fields.length);
  assert.deepEqual([...fields].sort(),wildcard?['*']:['accept','cookie','origin','x-example']);
  for(const [k,v]of [['cache-control','private, no-store'],['cdn-cache-control','no-store'],['cloudflare-cdn-cache-control','no-store']])assert.equal(r.headers[k],v);
  assert.equal(r.headers['x-content-type-options'],'nosniff');assert.ok(!r.body.includes('SECRET'));
}
export async function verify(t,base){
  await t.test('all38 raw Accept cases plus duplicate fields',async nested=>{
    for(const f of fixtures)await nested.test(f.name,async()=>{const r=await wire(base,f.hasMarkdown?'/':'/html-only',f.accept);policy(r);assert.equal(r.status,typeof f.expected==='number'?f.expected:200,f.name);if(typeof f.expected==='string')assert.equal(r.headers['content-type'],'text/'+f.expected+'; charset=utf-8');else assert.equal(r.headers['x-loads'],'0');});
    const r=await wire(base,'/','text/html;q=0.5','GET',{aCcEpT:'text/markdown'});assert.equal(r.status,200);assert.equal(r.headers['content-type'],'text/markdown; charset=utf-8');
  });
  await t.test('same URL safe HTML/Markdown, native paths/query and counts',async()=>{
    const attack='<script>alert("x")</script> & [x](javascript:alert(1)) 한글é';
    for(const path of ['/','/posts/hello-world','/account','/host-account','/wildcard'])for(const accept of ['text/html','text/markdown']){
      const r=await wire(base,path+'?q='+encodeURIComponent(attack),accept,'GET',{'x-example-user':'alice',Vary:'X-Attacker'});assert.equal(r.status,200);policy(r,path==='/wildcard');
      assert.equal(r.headers['x-loads'],'1');assert.equal(r.headers['x-html-renders'],accept==='text/html'?'1':'0');assert.equal(r.headers['content-type'],accept+'; charset=utf-8');assert.equal(Number(r.headers['content-length']),Buffer.byteLength(r.body));assert.ok(r.body.includes('한글é'));
      assert.deepEqual(r.headers['set-cookie'],['example=1; HttpOnly','example-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT']);
      assert.ok(!r.body.includes('<script>'));if(accept==='text/html')assert.ok(r.body.includes('&lt;script&gt;'));else assert.ok(r.body.includes('\\[x\\]\\(javascript:alert\\(1\\)\\)'));
    }
    const slug=await wire(base,'/posts/'+encodeURIComponent('<img>'), 'text/html');assert.ok(slug.body.includes('&lt;img&gt;'));assert.ok(!slug.body.includes('<img>'));
  });
  await t.test('host auth/resource extractors precede negotiation and optional gate',async()=>{
    for(const path of ['/account','/host-account'])for(const accept of ['text/html','text/markdown','broken','',' \t ']){
      const denied=await wire(base,path,accept);assert.equal(denied.status,401);policy(denied);assert.equal(denied.headers['x-loads'],'0');assert.equal(denied.headers['x-resource-checks'],'0');assert.equal(denied.headers['x-view-checks'],'0');assert.equal(denied.headers['www-authenticate'],'Example realm="local-demo"');assert.deepEqual(denied.headers['set-cookie'],['denied=1; HttpOnly','challenge=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT','example=1; HttpOnly','example-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT']);
      const resource=await wire(base,path,accept,'GET',{'x-example-user':'alice','x-example-resource':'deny'});assert.equal(resource.status,403);policy(resource);assert.equal(resource.headers['x-loads'],'0');assert.equal(resource.headers['x-resource-checks'],'1');
    }
    for(const accept of ['text/html','text/markdown','broken'])for(const [mode,status]of [['deny',403],['error',500]]){const r=await wire(base,'/account?gate='+mode,accept,'GET',{'x-example-user':'alice'});assert.equal(r.status,status);policy(r);assert.equal(r.headers['x-loads'],'0');assert.equal(r.headers['x-view-checks'],'1');}
    const allowed=await wire(base,'/account','text/markdown','GET',{'x-example-user':'alice'});assert.equal(allowed.headers['x-trace'],'policy-before,host-before,extractor,handler,gate,load,markdown,host-after,policy-after');
    const hostOnly=await wire(base,'/host-account?gate=deny','text/markdown','GET',{'x-example-user':'alice'});assert.equal(hostOnly.status,200);assert.equal(hostOnly.headers['x-view-checks'],'0');
    const owner=await wire(base,'/owners/bob','broken','GET',{'x-example-user':'alice'});assert.equal(owner.status,403);assert.equal(owner.headers['x-loads'],'0');
  });
  await t.test('native rejections and GET/HEAD status/headers/cookies/body parity',async()=>{
    for(const [path,accept,headers,status]of [['/','text/html',{},200],['/','text/markdown',{},200],['/','',{},200],['/html-only','text/markdown',{},406],['/account','broken',{},401],['/account?gate=deny','text/markdown',{'x-example-user':'alice'},403],['/posts/missing','text/markdown',{},404],['/?load=error','text/html',{},500],['/?load=deny','text/markdown',{},403],['/?render-error=1','text/markdown',{},500],['/numbers/nope','text/html',{},400],['/redirect','text/html',{},302]]){
      const a=await wire(base,path,accept,'GET',headers),b=await wire(base,path,accept,'HEAD',headers);assert.equal(a.status,status,path);assert.equal(b.status,status);assert.equal(b.bytes,0);policy(a);policy(b);
      for(const key of ['content-type','content-length','vary','cache-control','cdn-cache-control','cloudflare-cdn-cache-control','set-cookie','www-authenticate','location','x-loads','x-html-renders'])assert.deepEqual(b.headers[key],a.headers[key],path+':'+key);
    }
    for(const [path,accept]of [['/','text/html'],['/','text/markdown'],['/',''],['/account','broken'],['/?load=error','text/html'],['/stream','text/html']])await rawHead(base,path,accept);
  });
  await t.test('concurrent and alternating identities plus native pass-through methods',async()=>{
    await Promise.all(Array.from({length:24},async(_,i)=>{const user=i%2?'alice':'bob',r=await wire(base,'/account',i%3?'text/markdown':'text/html','GET',{'x-example-user':user});assert.equal(r.status,200);assert.equal(r.headers['x-loads'],'1');assert.ok(r.body.includes(user+' account'));assert.ok(!r.body.includes((user==='alice'?'bob':'alice')+' account'));}));
    for(const [path,method,status]of [['/api/echo','GET',200],['/robots.txt','GET',200],['/unregistered','GET',200],['/unknown','GET',404],['/account','POST',202],['/','POST',202],['/account','PUT',405]]){const r=await wire(base,path,'broken',method);assert.equal(r.status,status);assert.equal(r.headers.vary,undefined);assert.equal(r.headers['cdn-cache-control'],undefined);}
  });
  await t.test('incremental stream stays incremental; partial failure never becomes a new500',async()=>{
    const parts=await new Promise((resolve,reject)=>{const values=[];const req=request(base+'/stream',res=>{assert.equal(res.statusCode,200);policy({headers:res.headers,body:''});res.on('data',b=>values.push({at:Date.now(),body:b.toString()}));res.on('error',reject);res.on('end',()=>resolve(values));});req.on('error',reject);req.end();});
    assert.equal(parts.map(p=>p.body).join(''),'onetwo');assert.ok(parts.length>=2);assert.ok(parts.at(-1).at-parts[0].at>=200);
    const streamGet=await wire(base,'/stream','text/html'),streamHead=await wire(base,'/stream','text/html','HEAD');
    assert.equal(streamHead.status,streamGet.status);assert.equal(streamHead.bytes,0);policy(streamGet);policy(streamHead);
    for(const key of ['content-type','vary','cache-control','cdn-cache-control','cloudflare-cdn-cache-control','set-cookie'])assert.deepEqual(streamHead.headers[key],streamGet.headers[key],'stream '+key);
    const failed=await new Promise((resolve,reject)=>{const req=request(base+'/stream-error',res=>{let body='';res.on('data',b=>body+=b);res.on('aborted',()=>resolve({status:res.statusCode,headers:res.headers,body}));res.on('error',e=>{if(!res.aborted)reject(e);});res.on('end',()=>reject(new Error('Expected native stream abort')));});req.on('error',reject);req.end();});
    assert.equal(failed.status,200);policy(failed);assert.equal(failed.body,'one');
  });
}
