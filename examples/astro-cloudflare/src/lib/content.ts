import type { APIContext } from 'astro';
type Context = Pick<APIContext, 'params' | 'url' | 'locals'>;

export function loadHome({ locals }: Context) {
  locals.loads++;
  return { title: 'ddg-markdown-render', description: '안녕하세요. One URL, two representations.' };
}
export function loadPost({ params, url, locals }: Context) {
  locals.loads++;
  if (params.slug !== 'hello-world') return new Response('Missing post', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return { title: 'Hello world', description: '안녕하세요. Explicit Markdown.', query: url.searchParams.get('q') ?? '' };
}
export function loadAccount({ locals }: Context) {
  if (!locals.user) return new Response('Host access denied', { status: 401, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  locals.loads++;
  return { title: locals.user + ' account', description: 'Private for ' + locals.user };
}
