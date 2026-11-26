import { NextRequest, NextResponse } from 'next/server';
import { markdownProxy } from '@dotdotgod/markdown-render-next/proxy';
import { varyAccept } from '@dotdotgod/markdown-render-next';
import { authorizeExample } from './lib/auth';

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  // Host policy runs before representation selection, including direct internal URLs.
  if (pathname === '/account' || pathname === '/markdown-internal/account') {
    const access = authorizeExample(request.headers);
    if (access instanceof Response) {
      varyAccept(access.headers);
      access.headers.set('cache-control', 'private, no-store');
      return new Response(request.method === 'HEAD' ? null : access.body, access);
    }
  }
  let target: string | null;
  if (pathname === '/') target = '/markdown-internal/home';
  else if (/^\/posts\/[^/]+$/.test(pathname)) target = '/markdown-internal' + pathname;
  else if (pathname === '/account') target = '/markdown-internal/account';
  else if (pathname === '/html-only') target = null;
  else return NextResponse.next();

  const url = request.nextUrl.clone();
  if (target) url.pathname = target;
  const response = markdownProxy(request, target ? url : null);
  response.headers.set('X-Host-Proxy', 'preserved');
  response.headers.append('Vary', 'X-Example');
  return response;
}

export const config = {
  matcher: [{
    source: '/((?!api|_next/static|_next/image|favicon.ico|robots.txt).*)',
    missing: [
      { type: 'header', key: 'rsc' },
      { type: 'header', key: 'next-router-prefetch' },
      { type: 'header', key: 'purpose', value: 'prefetch' },
    ],
  }],
};
