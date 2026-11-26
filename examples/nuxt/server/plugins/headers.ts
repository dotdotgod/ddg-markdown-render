import { defineNitroPlugin } from 'nitropack/runtime';
export default defineNitroPlugin(app => {
  app.hooks.hook('render:response', response => {
    // Simulate a downstream renderer replacing headers. The library must finalize after this.
    response.headers ??= {};
    response.headers.vary = 'Origin, origin';
    response.headers['cache-control'] = 'public, max-age=999';
    response.headers['cdn-cache-control'] = 'public, max-age=999';
  });
  app.hooks.hook('beforeResponse', event => {
    const state = event.context.example;
    if (!state) return;
    event.node.res.setHeader('x-loads', String(state.loads));
    event.node.res.setHeader('x-html-renders', String(state.html));
    event.node.res.setHeader('x-host-checks', String(state.checks));
    event.node.res.setHeader('x-view-hooks', String(state.hooks));
    event.node.res.setHeader('x-host-middleware', 'preserved');
    event.node.res.setHeader('x-content-type-options', 'nosniff');
    event.node.res.appendHeader('set-cookie', ['nuxt-demo=1; HttpOnly', 'nuxt-second=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT']);
  });
});
