import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { test } from 'node:test';
import { runOwned } from './nuxt.process.mjs';
import { environment, start } from './aspnetcore.runtime.mjs';
import { verifyHost } from './aspnetcore.assertions.mjs';
const root = new URL('../', import.meta.url);

test('ASP.NET nupkg independent MVC + Razor Pages consumer', { timeout: 180000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-aspnetcore-package-'));
  const cleanup = [() => rm(temporary, { recursive: true, force: true })];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const env = await environment(temporary);
  const source = join(temporary, 'source'), consumer = join(temporary, 'consumer'), feed = join(temporary, 'feed');
  const filter = path => !['bin', 'obj', 'tests'].includes(basename(path));
  await cp(new URL('packages/aspnetcore/', root), source, { recursive: true, filter });
  await runOwned('dotnet', ['restore'], { cwd: source, env, signal: t.signal });
  await runOwned('dotnet', ['pack', '--no-restore', '-c', 'Release', '-o', feed, '-p:UseSharedCompilation=false'], { cwd: source, env, signal: t.signal });
  const files = await readdir(feed); assert.deepEqual(files, ['Dotdotgod.MarkdownRender.AspNetCore.0.1.0-alpha.0.nupkg']);
  const artifact = join(feed, files[0]);
  const listed = (await runOwned('unzip', ['-Z1', artifact], { env, signal: t.signal })).stdout.trim().split('\n');
  const fixed = ['_rels/.rels', '[Content_Types].xml', 'Dotdotgod.MarkdownRender.AspNetCore.nuspec', 'README.md', 'LICENSE',
    'lib/net10.0/Dotdotgod.MarkdownRender.AspNetCore.dll', 'lib/net10.0/Dotdotgod.MarkdownRender.AspNetCore.xml',
    'package/services/metadata/core-properties/nuget.psmdcp'];
  const allowedEntries = entries => entries.length === fixed.length && new Set(entries).size === fixed.length
    && fixed.every(file => entries.includes(file)) && entries.every(file => fixed.includes(file));
  assert.ok(allowedEntries(listed), listed.join('\n'));
  for (const injected of ['build/Injected.targets', 'buildTransitive/Injected.props', 'tools/tool.exe', 'runtimes/unknown.dll'])
    assert.equal(allowedEntries([...listed, injected]), false, 'reject unexpected artifact ' + injected);
  const license = (await runOwned('unzip', ['-p', artifact, 'LICENSE'], { env, signal: t.signal })).stdout;
  assert.equal(license, await readFile(new URL('LICENSE', root), 'utf8'));
  const nuspec = (await runOwned('unzip', ['-p', artifact, 'Dotdotgod.MarkdownRender.AspNetCore.nuspec'], { env, signal: t.signal })).stdout;
  assert.match(nuspec, /Apache-2.0/); assert.match(nuspec, /Microsoft.AspNetCore.App/); assert.ok(!nuspec.includes('<dependency ')); assert.ok(!nuspec.includes('<repository '));
  await cp(new URL('examples/aspnetcore/', root), consumer, { recursive: true, filter: path => !['bin', 'obj'].includes(basename(path)) });
  const manifest = await readFile(join(consumer, 'Example.csproj'), 'utf8');
  const consumerManifest = manifest.replace(/<ProjectReference[^>]+\/>/, '<PackageReference Include="Dotdotgod.MarkdownRender.AspNetCore" Version="[0.1.0-alpha.0]" />');
  assert.ok(!consumerManifest.includes('ProjectReference'));
  await writeFile(join(consumer, 'Example.csproj'), consumerManifest);
  // Empty package cache, only inspected local feed + public advisory source. No ProjectReference/path fallback.
  await writeFile(join(consumer, 'NuGet.Config'), `<?xml version="1.0" encoding="utf-8"?><configuration><packageSources><clear/><add key="local" value="${feed}"/></packageSources><auditSources><clear/><add key="nuget.org" value="https://api.nuget.org/v3/index.json"/></auditSources></configuration>`);
  await runOwned('dotnet', ['restore', '--no-cache'], { cwd: consumer, env, signal: t.signal });
  const assets = JSON.parse(await readFile(join(consumer, 'obj/project.assets.json'), 'utf8'));
  const installed = assets.libraries['Dotdotgod.MarkdownRender.AspNetCore/0.1.0-alpha.0'];
  assert.equal(installed.type, 'package'); assert.equal(installed.projectPath, undefined);
  assert.deepEqual(Object.keys(assets.packageFolders).map(path => resolve(path)), [resolve(env.NUGET_PACKAGES)]);
  assert.equal(Object.keys(assets.libraries).length, 1);
  assert.ok(Object.values(assets.libraries).every(library => library.type === 'package'));
  for (const framework of Object.values(assets.project.restore.frameworks)) assert.equal(Object.keys(framework.projectReferences ?? {}).length, 0);
  const audit = await runOwned('dotnet', ['list', 'package', '--vulnerable', '--include-transitive', '--format', 'json'], { cwd: consumer, env, signal: t.signal });
  const report = JSON.parse(audit.stdout.slice(audit.stdout.indexOf('{'))); assert.equal(report.projects.length, 1);
  for (const framework of report.projects[0].frameworks ?? []) for (const kind of ['topLevelPackages', 'transitivePackages']) assert.equal(framework[kind]?.length ?? 0, 0);
  await runOwned('dotnet', ['build', '--no-restore', '-c', 'Release', '-p:UseSharedCompilation=false'], { cwd: consumer, env, signal: t.signal });
  const base = await start(t, consumer, 'Release', env, cleanup);
  await verifyHost(t, base);
  t.diagnostic('Inspected ' + listed.length + ' nupkg entries, SHA256=' + createHash('sha256').update(await readFile(artifact)).digest('hex'));
  t.diagnostic('Fresh-cache local NuGet restore/audit/build and full MVC + Pages wire matrix passed, no ProjectReference. Public NuGet restore/signing/ownership deferred.');
});
