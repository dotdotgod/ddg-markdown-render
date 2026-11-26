import { createMarkdownHandler, createMarkdownMiddleware, escapeMarkdownText } from '@dotdotgod/markdown-render-nuxt';
import { createError, getRequestHeader, getRequestURL } from 'h3';
import { loadDocument, type PageData } from './lib/content';

const render = (data: PageData) => '# ' + escapeMarkdownText(data.title) + '\n\n' + escapeMarkdownText(data.description) + '\nQuery: ' + escapeMarkdownText(data.query ?? '') + '\n';
const publicView = createMarkdownHandler({ load: ({ event }) => loadDocument(event), render });
const protectedView = createMarkdownHandler({
  authorize: ({ event }) => {
    event.context.example.hooks++;
    if (getRequestHeader(event, 'x-example-hook') === 'throw') {
      event.node.res.setHeader('content-length', '999');
      event.node.res.setHeader('content-encoding', 'gzip');
      event.node.res.setHeader('etag', '"old"');
      throw new Error('SECRET authorize');
    }
    const thrown = getRequestHeader(event, 'x-example-hook');
    if (/^throw-(401|403|404)$/.test(thrown ?? '')) throw createError({ statusCode: Number(thrown!.slice(6)), message: 'View policy denied' });
    if (getRequestHeader(event, 'x-example-hook') === 'deny') return new Response('Extra gate denied', { status: 403, headers: { Vary: 'Origin' } });
  },
  load: ({ event }) => loadDocument(event), render,
});
const wildcard = createMarkdownHandler({ load: ({ event }) => loadDocument(event), render, vary: ['*'] });

export default createMarkdownMiddleware({
  vary: ['X-Example'],
  resolve(event) {
    const path = getRequestURL(event).pathname;
    if (path === '/html-only') return null;
    if (path === '/account') return protectedView;
    if (path === '/wildcard') return wildcard;
    if (['/', '/host-account', '/error', '/framework-error', '/framework-missing', '/early-wildcard'].includes(path) || /^\/posts\/[^/]+$/.test(path)) return publicView;
  },
  async host(event, next) {
    // Demo-only client-controlled identity, NOT production credential verification.
    const state = event.context.example = { loads: 0, html: 0, checks: 0, hooks: 0, user: undefined as string | undefined };
    event.node.res.setHeader('vary', getRequestURL(event).pathname === '/early-wildcard' ? '*' : 'Cookie');
    if (getRequestURL(event).pathname.includes('account')) {
      const thrown = getRequestHeader(event, 'x-example-host-error');
      if (/^(401|403|404)$/.test(thrown ?? '')) throw createError({ statusCode: Number(thrown), message: 'Host policy denied' });
      state.checks++;
      const user = getRequestHeader(event, 'x-example-user');
      if (user !== 'alice' && user !== 'bob') return new Response('Host denied', { status: 401, headers: [
        ['WWW-Authenticate', 'Example realm="demo"'], ['Set-Cookie', 'denied=1; HttpOnly'], ['Set-Cookie', 'challenge=1; HttpOnly'], ['Vary', 'Origin'],
      ] });
      if (getRequestHeader(event, 'x-example-resource') === 'deny') return new Response('Resource denied', { status: 403 });
      state.user = user;
    }
    return next();
  },
});
