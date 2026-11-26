import { fileURLToPath } from 'node:url';
import { useNuxt } from '@nuxt/kit';
export default defineNuxtConfig({
  modules: ['@dotdotgod/markdown-render-nuxt/module'],
  markdownRender: { middleware: fileURLToPath(new URL('./server/documents.ts', import.meta.url)) },
  devtools: { enabled: false },
  telemetry: false,
  // Optional bundle-size optimization is pathological on this baseline; keep the same runtime semantics.
  hooks: { 'modules:done'() { useNuxt().options.optimization.treeShake.composables.client = {}; } },
  nitro: {
    preset: 'node-server',
    // Ordinary host-owned chain; the adapter must not replace this setting.
    errorHandler: [fileURLToPath(new URL('./server/error-handler.ts', import.meta.url))],
  },
  compatibilityDate: '2026-10-19',
});
