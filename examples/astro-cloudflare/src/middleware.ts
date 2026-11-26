import { defineMiddleware } from 'astro:middleware';
import { createMarkdownMiddleware } from '@dotdotgod/markdown-render-astro';
import { authorizeHost } from './lib/auth';
import { resolveDocument } from './views';

const host = defineMiddleware(async (context, next) => {
  if (resolveDocument(context) === undefined) return next();
  context.cookies.set('astro-demo', '1', { path: '/', httpOnly: true });
  let denial: Response | undefined;
  if (['/account', '/host-account'].includes(context.url.pathname)) denial = authorizeHost(context);
  const response = denial ?? await next();
  const headers = new Headers(response.headers);
  headers.append('Vary', 'X-Example');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Host-Middleware', 'preserved');
  // The library must override more permissive CDN policies as well as browser caching.
  headers.set('CDN-Cache-Control', 'public, max-age=600');
  headers.set('Cloudflare-CDN-Cache-Control', 'public, max-age=600');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
});
const documents = createMarkdownMiddleware({ resolve: resolveDocument, host, vary: ['X-Example'] });

// Per-request counters expose control flow for tests; they are not authentication context.
export const onRequest = defineMiddleware(async (context, next) => {
  Object.assign(context.locals, { loads: 0, html: 0, hostChecks: 0, viewChecks: 0 });
  const response = await documents(context, next);
  if (!(response instanceof Response)) throw new Error('Missing document response');
  if (resolveDocument(context) === undefined || !['GET', 'HEAD'].includes(context.request.method)) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of [['X-Loads', context.locals.loads], ['X-HTML-Renders', context.locals.html], ['X-Host-Checks', context.locals.hostChecks], ['X-View-Checks', context.locals.viewChecks]]) {
    headers.set(String(name), String(value));
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
});
