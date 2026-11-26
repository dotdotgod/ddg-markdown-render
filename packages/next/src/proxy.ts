import { NextResponse, type NextRequest } from 'next/server.js';
import { negotiate } from './negotiate.js';
import { documentResponse, varyAccept } from './response.js';

/** Call only after host policy, with an explicit registered route and its internal URL. */
export function markdownProxy(request: NextRequest, target: URL | null): NextResponse | Response {
  if (target && (target.origin !== request.nextUrl.origin || target.username || target.password)) {
    throw new TypeError('Markdown rewrite targets must stay on the request origin');
  }
  const accept = request.headers.get('accept');
  if (!['GET', 'HEAD'].includes(request.method)
    || request.nextUrl.searchParams.has('_rsc')
    || request.headers.has('rsc') || request.headers.has('next-router-prefetch')
    || request.headers.get('purpose')?.toLowerCase() === 'prefetch'
    || accept?.toLowerCase().includes('text/x-component')) return NextResponse.next();

  const selection = negotiate(accept, target !== null);
  if (typeof selection === 'number') {
    return documentResponse(request, selection === 400 ? 'Bad Request' : 'Not Acceptable', { status: selection });
  }
  const response = selection === 'markdown' && target ? NextResponse.rewrite(target) : NextResponse.next();
  varyAccept(response.headers);
  response.headers.set('cache-control', 'private, no-store');
  return response;
}
