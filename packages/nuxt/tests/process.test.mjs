import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { ownedProcess, runOwned } from '../../../tests/nuxt.process.mjs';
const exec = promisify(execFile);

test('owned cleanup kills descendants after the leader exits', async t => {
  const owned = ownedProcess(process.execPath, ['-e', `const {spawn}=require('node:child_process'); const c=spawn(process.execPath,['-e','process.on("SIGTERM",()=>{});setInterval(()=>{},1000)'],{stdio:'ignore'}); console.log(c.pid); c.unref();`]);
  t.after(owned.stop);
  await owned.closed;
  const pid = Number(owned.stdout().trim()); assert.ok(pid > 0);
  await delay(100); await owned.stop(); await delay(50);
  const { stdout } = await exec('ps', ['-axo', 'pid=,stat=']);
  assert.ok(!stdout.split('\n').some(line => Number(line.trim().split(/\s+/)[0]) === pid && !line.includes('Z')), 'owned descendant must not remain running');
});

test('owned command timeout settles only after cleanup', async () => {
  await assert.rejects(runOwned(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { timeout: 50 }), /timeout/);
});
