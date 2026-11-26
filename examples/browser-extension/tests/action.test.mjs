import assert from 'node:assert/strict';
import test from 'node:test';
import { createActionHandler } from '../src/action.js';

function fakePlatform({ execute, openPopup, setPopup, query = async () => [{ id: 7, windowId: 3 }] } = {}) {
  const calls = [];
  return {
    calls,
    platform: {
      tabs: { query },
      scripting: { async executeScript(options) {
        calls.push(['executeScript', options]);
        await execute?.(options);
      } },
      action: {
        async setPopup(options) { calls.push(['setPopup', options]); await setPopup?.(options); },
        async openPopup(options) { calls.push(['openPopup', options]); await openPopup?.(options); },
      },
    },
  };
}
const tab = { id: 7, windowId: 3, url: 'https://example.com/private?secret=value#section' };
const popupCalls = [
  ['setPopup', { tabId: 7, popup: 'error.html' }],
  ['openPopup', { windowId: 3 }],
  ['setPopup', { tabId: 7, popup: '' }],
];

test('http and https action inject only the clicked top frame in the isolated world', async () => {
  const { platform, calls } = fakePlatform();
  const handle = createActionHandler(platform);
  await handle(tab);
  await handle({ ...tab, url: 'http://example.com/' });
  assert.deepEqual(calls, Array(2).fill(['executeScript', {
    target: { tabId: 7, frameIds: [0] }, world: 'ISOLATED', files: ['content.js'],
  }]));
});

test('repeat clicks reinvoke the common idempotent entry without a worker-side URL cache', async () => {
  const { platform, calls } = fakePlatform();
  const handle = createActionHandler(platform);
  await handle(tab);
  await handle(tab);
  assert.equal(calls.length, 2);
  assert.equal(calls[1][0], 'executeScript');
});

for (const url of ['chrome://settings/', 'edge://settings/', 'file:///private/file', 'about:blank', 'data:text/html,hi', 'not a URL', undefined]) {
  test(`unsupported scheme (${url?.split(':')[0] ?? 'missing'}) shows generic popup without injection`, async () => {
    const { platform, calls } = fakePlatform();
    await createActionHandler(platform)({ ...tab, url });
    assert.deepEqual(calls, popupCalls);
  });
}

test('injection rejection shows the extension error popup then clears it for retries', async () => {
  let fail = true;
  const { platform, calls } = fakePlatform({ execute() { if (fail) throw Error('sensitive URL/body'); } });
  const handle = createActionHandler(platform);
  await handle(tab);
  assert.deepEqual(calls.slice(1), popupCalls);
  fail = false;
  await handle(tab);
  assert.equal(calls.at(-1)[0], 'executeScript');
  assert.ok(!JSON.stringify(calls).includes('secret'));
});

test('popup rejection still clears its tab-scoped popup', async () => {
  const { platform, calls } = fakePlatform({ openPopup() { throw Error('cannot open'); } });
  await assert.rejects(createActionHandler(platform)({ ...tab, url: 'chrome://settings' }), /cannot open/);
  assert.deepEqual(calls, popupCalls);
});

test('popup setup rejection still attempts cleanup and allows a later action', async () => {
  const { platform, calls } = fakePlatform({ setPopup({ popup }) { if (popup) throw Error('closed tab'); } });
  const handle = createActionHandler(platform);
  await assert.rejects(handle({ ...tab, url: 'chrome://settings' }), /closed tab/);
  assert.deepEqual(calls, [popupCalls[0], popupCalls[2]]);
  await handle(tab);
  assert.equal(calls.at(-1)[0], 'executeScript');
});

test('concurrent failures cannot clear another in-flight popup and later actions still run', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  let opened;
  const opening = new Promise(resolve => { opened = resolve; });
  const { platform, calls } = fakePlatform({ async openPopup() { opened(); await pending; } });
  const handle = createActionHandler(platform);
  const first = handle({ ...tab, url: 'chrome://settings' });
  await opening;
  const second = handle({ ...tab, url: 'edge://settings' });
  await Promise.resolve();
  assert.equal(calls.length, 2);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(calls, [...popupCalls, ...popupCalls]);
});

for (const active of [[{ id: 8, windowId: 3 }], [{ id: 7, windowId: 4 }], []]) {
  test(`failed injection does not open an error popup after focus switches (${JSON.stringify(active)})`, async () => {
    const { platform, calls } = fakePlatform({
      execute() { throw Error('injection denied after focus switch'); },
      async query(options) {
        assert.deepEqual(options, { active: true, lastFocusedWindow: true });
        return active;
      },
    });
    await createActionHandler(platform)(tab);
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'executeScript');
  });
}

test('focus switch during popup setup clears the popup without opening it', async () => {
  let queries = 0;
  const { platform, calls } = fakePlatform({
    async query() { return [{ id: ++queries === 1 ? 7 : 8, windowId: 3 }]; },
  });
  await createActionHandler(platform)({ ...tab, url: 'chrome://settings' });
  assert.deepEqual(calls, [popupCalls[0], popupCalls[2]]);
});

test('a rejected popup does not poison subsequent actions', async () => {
  const { platform, calls } = fakePlatform({ openPopup() { throw Error('blocked'); } });
  const handle = createActionHandler(platform);
  await assert.rejects(handle({ ...tab, url: 'chrome://settings' }));
  await handle(tab);
  assert.equal(calls.at(-1)[0], 'executeScript');
});
