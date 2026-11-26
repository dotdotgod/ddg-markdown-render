import { defineNitroPlugin } from 'nitropack/runtime';
import { finalizeDocumentResponse } from './response.js';

export default defineNitroPlugin(app => {
  // Hookable's public afterEach runs after every beforeResponse subscriber, independent of plugin order.
  app.hooks.afterEach(hook => {
    if (hook.name === 'beforeResponse') { finalizeDocumentResponse(hook.args[0], hook.args[1]); }
  });
});
