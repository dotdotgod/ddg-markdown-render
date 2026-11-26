import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { ownedProcess } from './nuxt.process.mjs';

export async function environment(root) {
  const env = Object.fromEntries(['PATH', 'SYSTEMROOT', 'DOTNET_ROOT'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
  Object.assign(env, { HOME: join(root, 'home'), DOTNET_CLI_HOME: join(root, 'cli'), NUGET_PACKAGES: join(root, 'packages'),
    NUGET_HTTP_CACHE_PATH: join(root, 'http'), NUGET_PLUGINS_CACHE_PATH: join(root, 'plugins'), TMPDIR: join(root, 'tmp'),
    DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1', DOTNET_NOLOGO: '1', DOTNET_GENERATE_ASPNET_CERTIFICATE: 'false',
    DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE: 'true', DOTNET_CLI_USE_MSBUILD_SERVER: '0', MSBUILDDISABLENODEREUSE: '1' });
  await Promise.all(['HOME', 'DOTNET_CLI_HOME', 'NUGET_PACKAGES', 'NUGET_HTTP_CACHE_PATH', 'TMPDIR'].map(key => mkdir(env[key], { recursive: true })));
  return env;
}
export async function start(t, project, configuration, env, cleanup) {
  const child = ownedProcess('dotnet', ['bin/' + configuration + '/net10.0/Example.dll', '--urls', 'http://127.0.0.1:0'], {
    cwd: project, env: { ...env, ASPNETCORE_ENVIRONMENT: configuration === 'Debug' ? 'Development' : 'Production' },
  });
  cleanup.push(child.stop);
  for (let i = 0; i < 200; i++) {
    t.signal.throwIfAborted(); if (child.error()) throw child.error();
    if (child.child.exitCode !== null) throw new Error(child.output());
    const base = /LISTEN (http:\/\/127\.0\.0\.1:\d+)/.exec(child.output())?.[1];
    if (base) {
      if (!child.output().includes('RUNTIME 10.0.13')) throw new Error('Unexpected runtime: ' + child.output());
      return base;
    }
    await delay(100, undefined, { signal: t.signal });
  }
  throw new Error('Kestrel startup timeout: ' + child.output());
}
