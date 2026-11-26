export function varyAccept(headers: Headers, additional: readonly string[] = []): void {
  for (const field of additional) {
    if (!field || /[^!#$%&'*+.^_`|~0-9a-z-]/i.test(field)) throw new TypeError('Invalid Vary field name');
  }
  const vary = headers.get('vary');
  if (!vary) headers.delete('vary');
  const tokens = vary?.split(',').map(value => value.trim().toLowerCase()) ?? [];
  if (tokens.includes('*')) return;
  if (additional.includes('*')) {
    headers.set('vary', '*');
    return;
  }
  for (const field of ['Accept', ...additional]) {
    if (!tokens.includes(field.toLowerCase())) {
      headers.append('vary', field);
      tokens.push(field.toLowerCase());
    }
  }
}

export function documentResponse(request: Request, body: BodyInit | null, init: ResponseInit, vary: readonly string[] = []): Response {
  const headers = new Headers(init.headers);
  if (typeof body === 'string' && !headers.has('content-type')) headers.set('content-type', 'text/plain; charset=utf-8');
  varyAccept(headers, vary);
  headers.set('cache-control', 'private, no-store');
  return new Response(request.method === 'HEAD' ? null : body, { status: init.status, statusText: init.statusText, headers });
}
