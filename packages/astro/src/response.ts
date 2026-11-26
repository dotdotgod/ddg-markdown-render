export function varyAccept(headers: Headers, additional: readonly string[] = []): void {
  for (const field of additional) {
    if (!field || /[^!#$%&'*+.^_`|~0-9a-z-]/i.test(field)) throw new TypeError('Invalid Vary field name');
  }
  const fields = [...(headers.get('vary')?.split(',').map(value => value.trim()).filter(Boolean) ?? []), 'Accept', ...additional];
  if (fields.includes('*')) {
    headers.set('vary', '*');
    return;
  }
  const seen = new Set<string>();
  headers.set('vary', fields.filter(field => {
    const key = field.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(', '));
}

export function documentResponse(request: Request, body: BodyInit | null, init: ResponseInit, vary: readonly string[] = []): Response {
  const headers = new Headers(init.headers);
  // Astro can omit Content-Type on bodyless HEAD denials; use the same default as GET.
  if (!headers.has('content-type') && ![204, 205, 304].includes(init.status ?? 200)) headers.set('content-type', 'text/plain; charset=utf-8');
  if (/^text\/(html|plain)(?:;\s*charset=utf-8)?$/i.test(headers.get('content-type') ?? '')) {
    headers.set('content-type', headers.get('content-type')!.split(';')[0] + '; charset=utf-8');
  }
  varyAccept(headers, vary);
  headers.set('cache-control', 'private, no-store');
  headers.set('cdn-cache-control', 'no-store');
  headers.set('cloudflare-cdn-cache-control', 'no-store');
  // Astro reroutes null-body 404/500 responses after middleware; an empty stream keeps HEAD headers intact.
  const headBody = init.status === 404 || init.status === 500 ? new Uint8Array(0) : null;
  return new Response(request.method === 'HEAD' ? headBody : body, { status: init.status, statusText: init.statusText, headers });
}
