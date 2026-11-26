import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { start, wire } from './go.runtime.mjs';

const go = process.env.DDG_GO ?? 'go';
const root = fileURLToPath(new URL('../', import.meta.url));
test('Go versioned file-proxy artifact installs outside workspace without replace', { timeout: 180000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-go-package-'));
  const cleanup = [() => rm(temporary, { recursive: true, force: true })];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const module = 'ddg.local/markdown-render', version = 'v0.1.0-alpha.0';
  const proxy = join(temporary, 'proxy'), versions = join(proxy, module, '@v'), consumer = join(temporary, 'consumer');
  await mkdir(versions, { recursive: true }); await mkdir(consumer);
  const source = join(root, 'packages/go');
  const files = (await readdir(source)).filter(x => ['LICENSE', 'README.md', 'go.mod'].includes(x) || x.endsWith('.go') && !x.endsWith('_test.go')).sort();
  assert.deepEqual(files, ['LICENSE', 'README.md', 'escape.go', 'go.mod', 'handler.go', 'negotiate.go', 'response.go']);
  assert.equal(await readFile(join(source, 'LICENSE'), 'utf8'), await readFile(join(root, 'LICENSE'), 'utf8'));
  const env = Object.fromEntries(['PATH', 'TMPDIR', 'SYSTEMROOT'].filter(x => process.env[x]).map(x => [x, process.env[x]]));
  Object.assign(env, { HOME: join(temporary, 'home'), GOPATH: join(temporary, 'gopath'), GOMODCACHE: join(temporary, 'modcache'), GOCACHE: join(temporary, 'buildcache'), GOWORK: 'off', GOTOOLCHAIN: 'local', GOPROXY: 'file://' + proxy, GOSUMDB: 'off', GOPRIVATE: '', GONOSUMDB: '', GONOPROXY: '' });
  // Go module caches are read-only; clean through the native command before removing the owned root.
  cleanup.push(() => runOwned(go, ['clean', '-modcache'], { cwd: consumer, env }));
  const archive = join(versions, version + '.zip');
  await runOwned('python3', ['-c', `import sys,zipfile,pathlib
source,output,prefix,*files=sys.argv[1:]
with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED) as archive:
 for name in files:
  info=zipfile.ZipInfo(prefix+'/'+name,(2026,10,25,0,0,0));info.external_attr=0o644<<16;info.compress_type=zipfile.ZIP_DEFLATED
  archive.writestr(info,(pathlib.Path(source)/name).read_bytes())
`, source, archive, module + '@' + version, ...files], { env, signal: t.signal });
  await writeFile(join(versions, version + '.mod'), await readFile(join(source, 'go.mod')));
  await writeFile(join(versions, version + '.info'), JSON.stringify({ Version: version, Time: '2026-10-25T00:00:00Z' }));
  await writeFile(join(versions, 'list'), version + '\n');
  await writeFile(join(consumer, 'go.mod'), 'module ddg.local/independent-consumer\n\ngo 1.27.3\n\nrequire ' + module + ' ' + version + '\n');
  await cp(join(root, 'examples/go/main.go'), join(consumer, 'main.go'));
  const download = JSON.parse((await runOwned(go, ['mod', 'download', '-json', module + '@' + version], { cwd: consumer, env, signal: t.signal })).stdout);
  assert.equal(download.Version, version); assert.ok(download.Dir.startsWith(env.GOMODCACHE)); assert.match(download.Sum, /^h1:/);
  const verified = await runOwned(go, ['mod', 'verify'], { cwd: consumer, env, signal: t.signal }); assert.match(verified.stdout, /all modules verified/);
  const list = JSON.parse((await runOwned(go, ['list', '-m', '-json', module], { cwd: consumer, env, signal: t.signal })).stdout); assert.equal(list.Replace, undefined);
  await runOwned(go, ['build', '-trimpath', '-o', 'consumer', '.'], { cwd: consumer, env, signal: t.signal, timeout: 150000 });
  const serverContext = { signal: t.signal, after: stop => cleanup.push(stop) };
  const base = await start(serverContext, join(consumer, 'consumer'), [], consumer, env);
  for (const accept of ['text/html', 'text/markdown']) {
    const response = await wire(base, '/account', accept, 'GET', { 'X-Example-User': 'alice' });
    assert.equal(response.status, 200); assert.equal(response.headers['content-type'], accept + '; charset=utf-8');
    assert.equal(response.headers['x-loads'], '1'); assert.equal(response.headers['x-html-renders'], accept === 'text/html' ? '1' : '0');
    assert.equal(response.headers['cache-control'], 'private, no-store');
  }
  const hash = createHash('sha256').update(await readFile(archive)).digest('hex');
  t.diagnostic('Local artifact ' + files.length + ' files, SHA256=' + hash + ', module checksum=' + download.Sum);
  t.diagnostic('Independent module download/verify/build/real HTTP passed; file proxy only, GOSUMDB=off only for this local artifact. Public VCS/proxy/sumdb remain unverified.');
});
