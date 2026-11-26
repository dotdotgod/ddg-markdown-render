import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { environment, buildSources, start, audit } from './spring.runtime.mjs';
import { verify } from './spring.assertions.mjs';
const root = new URL('../', import.meta.url), name = 'markdown-render-spring-0.1.0-alpha.0';
const namespace = 'com/dotdotgod/markdownrender/';
const classes = ['MarkdownView', 'MarkdownView$Renderer', 'MarkdownView$Loader', 'MarkdownView$Authorize', 'DocumentFilter', 'DocumentFilter$Policy', 'DocumentFilter$PolicyResponse', 'DocumentFilter$PolicyResponse$1', 'DocumentFilter$PolicyResponse$2', 'DocumentFilter$PolicyResponse$3', 'DocumentRegistration', 'Negotiation', 'Negotiation$Selection', 'Negotiation$Range'].map(n => namespace + n + '.class');
const metadata = ['META-INF/MANIFEST.MF', 'META-INF/LICENSE', 'META-INF/README.md', 'META-INF/maven/com.dotdotgod/markdown-render-spring/pom.xml', 'META-INF/maven/com.dotdotgod/markdown-render-spring/pom.properties'];
const sources = ['Negotiation', 'DocumentRegistration', 'MarkdownView', 'DocumentFilter'].map(n => namespace + n + '.java');
const docTypes = ['MarkdownView.Renderer', 'MarkdownView.Loader', 'MarkdownView.Authorize', 'MarkdownView', 'Negotiation.Selection', 'Negotiation', 'DocumentRegistration', 'DocumentFilter'];
const docFiles = ['tag-search-index.js', 'overview-tree.html', 'module-search-index.js', 'index.html', 'package-search-index.js', 'link.svg', 'index-all.html', 'allpackages-index.html', 'resources/x.png', 'resources/glass.png', 'member-search-index.js', 'copy.svg', 'script.js', 'stylesheet.css', 'search-page.js', 'help-doc.html', 'script-dir/jquery-ui.min.js', 'script-dir/jquery-ui.min.css', 'script-dir/jquery-3.7.1.min.js', 'element-list', 'search.html', 'allclasses-index.html', 'legal/jquery.md', 'legal/LICENSE', 'legal/ADDITIONAL_LICENSE_INFO', 'legal/ASSEMBLY_EXCEPTION', 'legal/jqueryUI.md', 'type-search-index.js', 'search.js', 'META-INF/MANIFEST.MF', ...docTypes.flatMap(n => [namespace + n + '.html', namespace + 'class-use/' + n + '.html']), ...['package-use', 'package-summary', 'package-tree'].map(n => namespace + n + '.html'), namespace + 'doc-files/LICENSE'];
function exact(actual, expected) { assert.deepEqual([...actual].sort(), [...expected].sort()); assert.equal(new Set(actual).size, actual.length); }

test('Spring actual JAR/source/javadoc and independent fresh Maven consumer', { timeout: 360000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-spring-package-')), cleanup = [() => rm(temporary, { recursive: true, force: true })];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const built = await buildSources(t, join(temporary, 'build'));
  const license = await readFile(new URL('LICENSE', root), 'utf8'), hashes = {};
  for (const [classifier, expected, licensePath] of [['', [...classes, ...metadata], 'META-INF/LICENSE'], ['-sources', [...sources, ...metadata, namespace + 'doc-files/LICENSE'], 'META-INF/LICENSE'], ['-javadoc', docFiles, namespace + 'doc-files/LICENSE']]) {
    const artifact = join(built.library, 'target', name + classifier + '.jar');
    const listed = (await runOwned('unzip', ['-Z1', artifact], { env: built.env, signal: t.signal })).stdout.trim().split('\n').filter(path => !path.endsWith('/'));
    exact(listed, expected);
    for (const extra of ['application.properties', '.env', 'BOOT-INF/classes/Injected.class']) assert.throws(() => exact([...listed, extra], expected));
    assert.equal((await runOwned('unzip', ['-p', artifact, licensePath], { env: built.env, signal: t.signal })).stdout, license);
    hashes[classifier || 'runtime'] = createHash('sha256').update(await readFile(artifact)).digest('hex');
  }
  const pom = await readFile(join(built.library, 'pom.xml'), 'utf8'); assert.ok(!pom.includes('<scm>')); assert.ok(!pom.includes('<systemPath>')); assert.ok(!pom.includes('spring-boot-starter'));
  const feed = join(temporary, 'feed'), versionPath = join(feed, 'com/dotdotgod/markdown-render-spring/0.1.0-alpha.0'); await mkdir(versionPath, { recursive: true });
  await cp(built.artifact, join(versionPath, name + '.jar')); await writeFile(join(versionPath, name + '.pom'), pom);
  const consumer = join(temporary, 'consumer'); await cp(new URL('examples/spring/', root), consumer, { recursive: true, filter: path => basename(path) !== 'target' });
  const manifest = await readFile(join(consumer, 'pom.xml'), 'utf8');
  await writeFile(join(consumer, 'pom.xml'), manifest.replace('<build>', '<repositories><repository><id>inspected-artifact</id><url>' + new URL('file://' + feed).href + '</url></repository></repositories>\n  <build>'));
  // Separate, initially empty repository: no installed adapter/source/reactor fallback.
  const env = await environment(join(temporary, 'independent'));
  await runOwned('mvn', ['-B', '-ntp', 'verify', 'dependency:build-classpath', '-Dmdep.outputFile=target/classpath.txt'], { cwd: consumer, env, signal: t.signal, timeout: 180000 });
  const classpath = await readFile(join(consumer, 'target/classpath.txt'), 'utf8');
  assert.ok(classpath.includes(join(temporary, 'independent/repository/com/dotdotgod/markdown-render-spring/0.1.0-alpha.0', name + '.jar')));
  assert.ok(!classpath.includes(built.library)); assert.ok(!classpath.includes('target/classes')); assert.ok(!manifest.includes('<modules>'));
  const downloaded = join(temporary, 'independent/repository/com/dotdotgod/markdown-render-spring/0.1.0-alpha.0', name + '.jar');
  assert.equal(createHash('sha256').update(await readFile(downloaded)).digest('hex'), hashes.runtime);
  await verify(t, await start(t, consumer, env, 'jar', cleanup));
  await t.test('independent required runtime graph audit', nested => audit(nested, consumer, env, 'Independent required runtime graph', 'runtime'));
  t.diagnostic('Actual artifacts SHA256 ' + JSON.stringify(hashes));
  t.diagnostic('Fresh repository restored inspected file-feed JAR, compiled/MockMvc-tested/Boot-packaged and ran native HTTP. No reactor/source/systemPath fallback; Central/signing/SCM remain deferred.');
});
