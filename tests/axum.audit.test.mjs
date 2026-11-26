import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateAuditReport } from './axum.runtime.mjs';
test('native cargo audit errors/incomplete/inconsistent reports never pass as clean',()=>{
  const good={vulnerabilities:{found:false,count:0,list:[]},warnings:{},lockfile:{'dependency-count':32},database:{'last-commit':'verified-db-revision'}};
  validateAuditReport(good);
  for(const bad of [null,[],{}, {...good,error:'failed'}, {...good,errors:[]}, {...good,vulnerabilities:{found:false,count:0}}, {...good,vulnerabilities:{found:false,count:0,list:[{id:'unexpected'}]}}, {...good,lockfile:{'dependency-count':0}}, {...good,database:{'last-commit':''}}, {...good,warnings:{unmaintained:['crate']}}])assert.throws(()=>validateAuditReport(bad));
});
