import { build } from 'esbuild';
await build({ entryPoints: ['client.js'], bundle: true, format: 'esm', outfile: 'dist/reader.js', target: ['chrome127', 'safari15.4'] });
