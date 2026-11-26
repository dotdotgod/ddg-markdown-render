import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const dist = new URL('dist/', import.meta.url);
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await Promise.all([
  build({ absWorkingDir: root, entryPoints: ['src/content.js'], outfile: 'dist/content.js', bundle: true, format: 'iife', platform: 'browser', target: 'chrome127', legalComments: 'inline' }),
  build({ absWorkingDir: root, entryPoints: ['src/service-worker.js'], outfile: 'dist/service-worker.js', bundle: true, format: 'esm', platform: 'browser', target: 'chrome127', legalComments: 'inline' }),
  copyFile(new URL('../../packages/reader/THIRD_PARTY_NOTICES.md', import.meta.url), new URL('THIRD_PARTY_NOTICES.md', dist)),
  copyFile(new URL('../../LICENSE', import.meta.url), new URL('LICENSE', dist)),
  ...['manifest.json', 'error.html'].map(file => copyFile(new URL(file, import.meta.url), new URL(file, dist))),
]);
