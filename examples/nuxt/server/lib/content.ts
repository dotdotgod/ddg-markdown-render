import { createError, getRequestURL, type H3Event } from 'h3';
export type PageData = { title: string; description: string; query?: string };
export async function loadDocument(event: H3Event): Promise<PageData | Response> {
  const state = event.context.example;
  state.loads++;
  const url = getRequestURL(event);
  const slug = /^\/posts\/([^/]+)$/.exec(url.pathname)?.[1];
  if (url.pathname === '/framework-missing') throw createError({ statusCode: 404, message: 'Framework missing' });
  if (slug && slug !== 'hello-world') return new Response('Missing post', { status: 404 });
  if (['/error', '/framework-error'].includes(url.pathname)) throw new Error('SECRET loader');
  if (url.pathname.includes('account')) {
    if (!state.user) return new Response('Unauthorized', { status: 401 });
    await new Promise(resolve => setTimeout(resolve, 5));
    return { title: state.user + ' account', description: 'Private demo content' };
  }
  return { title: slug ? 'Hello world' : 'Nuxt Markdown example', description: 'Shared explicit data', query: url.searchParams.get('q') ?? '' };
}
