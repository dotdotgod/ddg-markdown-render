import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildSources, start, audit } from './spring.runtime.mjs';
import { verify } from './spring.assertions.mjs';

test('Spring MVC native classes + packaged JAR', { timeout: 360000 }, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'ddg-spring-http-')), cleanup = [() => rm(temporary, { recursive: true, force: true })];
  t.after(async () => { for (const stop of cleanup.reverse()) await stop(); });
  const built = await buildSources(t, temporary);
  for (const mode of ['classes', 'jar']) await t.test(mode, async modeTest => { await verify(modeTest, await start(t, built.app, built.env, mode, cleanup)); });
  await t.test('library required runtime audit', nested => audit(nested, built.library, built.env, 'Library required runtime graph', 'runtime'));
  await t.test('library test/provided graph audit', nested => audit(nested, built.library, built.env, 'Library test/provided graph'));
  await t.test('host/test exact dependency audit', nested => audit(nested, built.app, built.env, 'Host/test graph'));
});
