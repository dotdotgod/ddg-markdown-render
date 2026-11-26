import assert from 'node:assert/strict';
import { cp, mkdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { runOwned, ownedProcess } from './nuxt.process.mjs';
export { wire } from './go.runtime.mjs';
const root = new URL('../', import.meta.url);
export async function environment(temporary) {
  const env = Object.fromEntries(['PATH', 'JAVA_HOME', 'SYSTEMROOT'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
  Object.assign(env, { HOME: join(temporary, 'home'), TMPDIR: join(temporary, 'tmp'), MAVEN_OPTS: '-Dmaven.repo.local=' + join(temporary, 'repository'), JAVA_TOOL_OPTIONS: '-Djava.io.tmpdir=' + join(temporary, 'tmp') });
  await mkdir(env.HOME, { recursive: true }); await mkdir(env.TMPDIR, { recursive: true }); return env;
}
export async function buildSources(t, temporary) {
  const env = await environment(temporary), library = join(temporary, 'packages/spring'), app = join(temporary, 'examples/spring');
  const filter = source => basename(source) !== 'target' && !basename(source).startsWith('.env');
  await cp(new URL('packages/spring/', root), library, { recursive: true, filter });
  await cp(new URL('examples/spring/', root), app, { recursive: true, filter });
  await cp(new URL('tests/fixtures/', root), join(temporary, 'tests/fixtures'), { recursive: true });
  await runOwned('mvn', ['-B', '-ntp', 'verify'], { cwd: library, env, signal: t.signal, timeout: 180000 });
  const artifact = join(library, 'target/markdown-render-spring-0.1.0-alpha.0.jar');
  await runOwned('mvn', ['-B', '-ntp', 'org.apache.maven.plugins:maven-install-plugin:3.1.4:install-file', '-Dfile=' + artifact, '-DpomFile=' + join(library, 'pom.xml')], { cwd: library, env, signal: t.signal });
  await runOwned('mvn', ['-B', '-ntp', 'verify', 'dependency:build-classpath', '-Dmdep.outputFile=target/classpath.txt'], { cwd: app, env, signal: t.signal, timeout: 180000 });
  return { env, library, app, artifact };
}
export async function start(t, app, env, mode, cleanup) {
  const args = mode === 'classes' ? ['-cp', 'target/classes:' + (await readFile(join(app, 'target/classpath.txt'), 'utf8')).trim(), 'local.example.App'] : ['-jar', 'target/spring-example-0.0.0-local.jar'];
  args.push('--server.address=127.0.0.1', '--server.port=0', '--spring.main.banner-mode=off', '--logging.level.root=ERROR');
  const child = ownedProcess('java', args, { cwd: app, env }); cleanup.push(child.stop);
  for (let i = 0; i < 300; i++) {
    t.signal.throwIfAborted(); if (child.error()) throw child.error(); if (child.child.exitCode !== null) throw new Error(child.output());
    const base = /LISTEN (http:\/\/127\.0\.0\.1:\d+)/.exec(child.output())?.[1]; if (base) return base;
    await delay(100, undefined, { signal: t.signal });
  }
  assert.fail('Spring startup: ' + child.output());
}
export function validateAuditResults(result, graph) {
  assert.ok(result && typeof result === 'object' && !Array.isArray(result) && Array.isArray(result.results), 'Malformed OSV response');
  assert.deepEqual(Object.keys(result), ['results'], 'OSV top-level error/unknown schema');
  assert.equal(result.results.length, graph.length);
  for (let i = 0; i < graph.length; i++) {
    const item = result.results[i];
    assert.ok(item && typeof item === 'object' && !Array.isArray(item), 'Malformed OSV result');
    assert.ok(Object.keys(item).every(key => ['vulns', 'next_page_token'].includes(key)), 'OSV query error/unknown result schema: ' + JSON.stringify(item));
    if (item.vulns !== undefined) assert.ok(Array.isArray(item.vulns) && item.vulns.every(v => v && typeof v.id === 'string'), 'Malformed OSV vulnerabilities');
    assert.ok(!item.next_page_token, 'OSV pagination incomplete');
    assert.equal(item.vulns?.length ?? 0, 0, JSON.stringify({ package: graph[i], result: item }));
  }
}
export async function audit(t, cwd, env, label, scope) {
  await runOwned('mvn', ['-B', '-ntp', 'org.apache.maven.plugins:maven-dependency-plugin:3.11.0:tree', '-DoutputType=json', '-DoutputFile=target/audit-tree.json', ...(scope ? ['-Dscope=' + scope] : [])], { cwd, env, signal: t.signal });
  const tree = JSON.parse(await readFile(join(cwd, 'target/audit-tree.json'), 'utf8')), packages = new Map();
  function visit(node) { for (const child of node.children ?? []) { if (child.groupId !== 'com.dotdotgod') packages.set(child.groupId + ':' + child.artifactId + '@' + child.version, child); visit(child); } }
  visit(tree); const graph = [...packages.values()];
  const response = await fetch('https://api.osv.dev/v1/querybatch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ queries: graph.map(p => ({ package: { ecosystem: 'Maven', name: p.groupId + ':' + p.artifactId }, version: p.version })) }), signal: AbortSignal.any([t.signal, AbortSignal.timeout(60000)]) });
  assert.equal(response.status, 200); validateAuditResults(await response.json(), graph);
  t.diagnostic(label + ': exact Maven coordinates=' + graph.length + '; OSV findings=0; includes declared scopes, no reachability/build-plugin/JDK/OS certification');
}
