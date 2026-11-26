export class ReaderError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function documentURL(href) {
  const url = new URL(href);
  if (!['http:', 'https:'].includes(url.protocol)) throw new ReaderError('scheme');
  url.hash = '';
  return url.href;
}

export async function fetchMarkdown(url, signal, fetcher = globalThis.fetch) {
  let reader;
  let body;
  try {
    const response = await fetcher(url, {
      method: 'GET', headers: { Accept: 'text/markdown' },
      credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal
    });
    body = response.body;
    const statuses = { 401: 'login', 403: 'forbidden', 404: 'missing', 406: 'unsupported' };
    if (response.status !== 200) throw new ReaderError(statuses[response.status] || (response.status >= 500 ? 'server' : 'status'));
    if (response.redirected || response.type === 'opaqueredirect') throw new ReaderError('transport');
    const type = response.headers.get('content-type') || '';
    if (type.split(';')[0].trim().toLowerCase() !== 'text/markdown') throw new ReaderError('unsupported');
    for (const parameter of type.split(';').slice(1)) {
      const match = /^\s*charset\s*=\s*(.*?)\s*$/i.exec(parameter);
      if (match && !/^"?utf-8"?$/i.test(match[1])) throw new ReaderError('encoding');
    }
    if (!response.body) return '';
    reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let bytes = 0;
    let text = '';
    while (true) {
      const { done, value } = await reader.read();
      if (signal.aborted) throw new ReaderError('transport');
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 65536) throw new ReaderError('size');
      try { text += decoder.decode(value, { stream: true }); }
      catch { throw new ReaderError('encoding'); }
    }
    try { return text + decoder.decode(); }
    catch { throw new ReaderError('encoding'); }
  } catch (error) {
    if (error instanceof ReaderError) throw error;
    throw new ReaderError('transport');
  } finally {
    if (reader) {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    } else if (body) await body.cancel().catch(() => {});
  }
}
