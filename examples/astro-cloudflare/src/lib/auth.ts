import type { APIContext } from 'astro';

// Demo identities only: clients can set this header. This is not credential verification.
export function authorizeHost(context: APIContext): Response | undefined {
  context.locals.hostChecks++;
  if (context.request.headers.has('x-example-auth-throw')) throw new Error('SECRET auth');
  const user = context.request.headers.get('x-example-user');
  if (user !== 'alice' && user !== 'bob') {
    return new Response('Host access denied', { status: 401, headers: [
      ['Content-Type', 'text/plain; charset=utf-8'], ['WWW-Authenticate', 'Example realm="local-demo"'],
      ['X-Host-Denial', 'preserved'], ['Vary', 'Origin'],
      ['Set-Cookie', 'denial-one=1; Path=/; HttpOnly'],
      ['Set-Cookie', 'denial-two=2; Path=/; Expires=Wed, 01 Jan 2031 00:00:00 GMT'],
    ] });
  }
  context.locals.user = user;
}
export function authorizeView({ request, locals }: Pick<APIContext, 'request' | 'locals'>) {
  locals.viewChecks++;
  if (request.headers.has('x-example-view-throw')) throw new Error('SECRET view');
  if (request.headers.has('x-example-view-deny')) return new Response('View access denied', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  return { user: locals.user };
}
