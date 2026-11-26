import { isError, sendWebResponse, setResponseHeaders, setResponseStatus, send } from 'h3';
import { defineNitroErrorHandler } from 'nitropack/runtime';
import { finalizeDocumentResponse } from '@dotdotgod/markdown-render-nuxt';

// Host-owned policy: preserve deliberate H3 4xx, hide unexpected exceptions.
// Direct-send error handlers must finalize immediately before send, not rely on beforeResponse.
export default defineNitroErrorHandler(async (error, event, { defaultHandler }) => {
  if (event.handled || event.node.res.headersSent) return;
  const intentional = isError(error) && error.statusCode >= 400 && error.statusCode < 500;
  const standard = await defaultHandler(error, event, { json: true, silent: true });
  const status = intentional ? error.statusCode : 500;
  const headers = new Headers(standard.headers);
  headers.set('content-type', 'text/plain; charset=utf-8');
  headers.set('vary', 'Origin');
  headers.append('set-cookie', 'host-error=1; HttpOnly');
  headers.append('set-cookie', 'host-challenge=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT');
  if (status === 401) headers.set('www-authenticate', 'Example realm="host-error"');
  const state = event.context.example;
  if (state) {
    headers.set('x-loads', String(state.loads)); headers.set('x-html-renders', String(state.html));
    headers.set('x-host-checks', String(state.checks)); headers.set('x-view-hooks', String(state.hooks));
  }
  for (const name of ['content-length', 'content-encoding', 'transfer-encoding', 'etag', 'last-modified', 'content-range']) event.node.res.removeHeader(name);
  const body = intentional ? 'Host error: ' + error.message : 'Internal Server Error';
  const response = { body: new Response(event.method === 'HEAD' ? null : body, { status, headers }) };
  if (!finalizeDocumentResponse(event, response)) {
    // Unregistered errors use the ordinary host/default policy, not document finalization.
    setResponseHeaders(event, standard.headers);
    setResponseStatus(event, standard.status, standard.statusText);
    return send(event, typeof standard.body === 'string' ? standard.body : JSON.stringify(standard.body));
  }
  return sendWebResponse(event, response.body);
});
