import { getResponseHeaders, setResponseHeaders, type H3Event } from 'h3';

export function varyAccept(headers: Headers, additional: readonly string[] = []): void {
  for (const field of additional) {
    if (!field || /[^!#$%&'*+.^_`|~0-9a-z-]/i.test(field)) throw new TypeError('Invalid Vary field name');
  }
  const fields = [...(headers.get('vary')?.split(',').map(value => value.trim()).filter(Boolean) ?? []), 'Accept', ...additional];
  const seen = new Set<string>();
  headers.set('vary', fields.includes('*') ? '*' : fields.filter(field => {
    const key = field.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).join(', '));
}

export function documentResponse(method: string, body: BodyInit | null, init: ResponseInit = {}, vary: readonly string[] = []): Response {
  const headers = new Headers(init.headers);
  finalizeHeaders(headers, vary);
  if (!headers.has('content-type') && ![204, 205, 304].includes(init.status ?? 200)) headers.set('content-type', 'text/plain; charset=utf-8');
  if (method === 'HEAD' && body instanceof ReadableStream) cancelBody(body);
  return new Response(method === 'HEAD' ? null : body, { status: init.status, statusText: init.statusText, headers });
}

function cancelBody(body: ReadableStream): void {
  // Stream producers must release resources from cancel; do not read or buffer a HEAD body.
  void body.cancel().catch(() => undefined);
}

function finalizeHeaders(headers: Headers, vary: readonly string[]): void {
  varyAccept(headers, vary);
  headers.set('cache-control', 'private, no-store');
  headers.set('cdn-cache-control', 'no-store');
  headers.set('cloudflare-cdn-cache-control', 'no-store');
  const type = headers.get('content-type');
  if (type && /^text\/(html|markdown|plain)(?:;\s*charset=utf-8)?$/i.test(type)) headers.set('content-type', type.split(';')[0] + '; charset=utf-8');
}

/** Do not replace a committed response; discard stale entity metadata before a synthesized error. */
export function genericError(event: H3Event, vary: readonly string[] = []): Response | undefined {
  if (event.handled || event.node.res.headersSent) return;
  for (const name of ['content-length', 'content-encoding', 'transfer-encoding', 'etag', 'last-modified', 'content-range', 'accept-ranges', 'content-md5', 'digest']) event.node.res.removeHeader(name);
  return documentResponse(event.method, 'Internal Server Error', { status: 500 }, vary);
}

// Request-local registration, never derived from incoming Vary or identity headers.
export const documentPolicy = Symbol('markdown-render-nuxt.policy');
export type DocumentPolicy = { vary: readonly string[]; existingVary?: string };
export type DocumentEvent = H3Event & { context: H3Event['context'] & { [documentPolicy]?: DocumentPolicy } };

/** Official Nitro beforeResponse hook; runs after SSR/render:response and does not read the body. */
export function finalizeDocumentResponse(event: DocumentEvent, response: { body?: unknown }): boolean {
  const policy = event.context[documentPolicy];
  if (!policy || event.node.res.headersSent) return false;
  const headers = new Headers();
  for (const [name, value] of Object.entries(getResponseHeaders(event))) {
    if (name.toLowerCase() !== 'set-cookie' && value !== undefined) headers.set(name, String(value));
  }
  if (response.body instanceof Response) {
    for (const [name, value] of response.body.headers) if (name !== 'set-cookie') {
      if (name === 'vary' && headers.has('vary')) headers.append(name, value);
      else headers.set(name, value);
    }
  }
  if (policy.existingVary) headers.append('vary', policy.existingVary);
  finalizeHeaders(headers, policy.vary);
  // Do not overwrite cookies; H3 preserves the original Node and Web Response cookie lists.
  if (response.body instanceof Response) {
    const original = response.body;
    const merged = new Headers(original.headers);
    for (const [name, value] of headers) merged.set(name, value);
    if (event.method === 'HEAD' && original.body) cancelBody(original.body);
    response.body = new Response(event.method === 'HEAD' ? null : original.body, { status: original.status, statusText: original.statusText, headers: merged });
  }
  setResponseHeaders(event, Object.fromEntries(headers));
  return true;
}
