import { isAbsolute } from 'node:path';
import { addServerHandler, addServerPlugin, createResolver, defineNuxtModule } from '@nuxt/kit';
import type { NuxtModule } from '@nuxt/schema';

export type ModuleOptions = { /** Absolute path to a server-only createMarkdownMiddleware export. */ middleware: string };
const module: NuxtModule<ModuleOptions> = defineNuxtModule<ModuleOptions>({
  meta: { name: '@dotdotgod/markdown-render-nuxt', configKey: 'markdownRender', compatibility: { nuxt: '4.6.4' } },
  setup(options) {
    if (!options.middleware || !isAbsolute(options.middleware)) throw new TypeError('markdownRender.middleware must be an absolute server file path');
    const resolver = createResolver(import.meta.url);
    addServerPlugin(resolver.resolve('./runtime/plugin.js'));
    addServerHandler({ handler: options.middleware, middleware: true });
  },
});
export default module;
