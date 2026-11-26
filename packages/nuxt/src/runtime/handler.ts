import { getRequestURL, isError, type H3Event } from 'h3';
import { negotiate } from './negotiate.js';
import { documentResponse, genericError, varyAccept } from './response.js';

export type DocumentContext<Access = unknown> = { event: H3Event; url: URL; access: Access };
export type MarkdownView<Data, Access = undefined> = {
  vary?: readonly string[];
  authorize?: (context: Omit<DocumentContext, 'access'>) => Access | Response | Promise<Access | Response>;
  load: (context: DocumentContext<Access>) => Data | Response | Promise<Data | Response>;
  render: (data: Data) => string | Promise<string>;
};
export type MarkdownHandler = ((event: H3Event, html?: () => unknown, negotiateRepresentation?: boolean) => Promise<unknown>) & { readonly vary: readonly string[] };

/** Read raw Node fields, preserving missing vs explicitly empty and multiple Accept lines. */
export function rawAccept(event: H3Event): string | null {
  const values: string[] = [];
  for (let i = 0; i < event.node.req.rawHeaders.length; i += 2) {
    if (event.node.req.rawHeaders[i]?.toLowerCase() === 'accept') values.push(event.node.req.rawHeaders[i + 1] ?? '');
  }
  return values.length ? values.join(',') : null;
}

export function createMarkdownHandler<Data, Access = undefined>(view: MarkdownView<Data, Access>): MarkdownHandler {
  const vary = Object.freeze([...(view.vary ?? [])]);
  varyAccept(new Headers(), vary);
  const handler = async (event: H3Event, html?: () => unknown, negotiateRepresentation = true): Promise<unknown> => {
    const reply = (body: BodyInit | null, init: ResponseInit = {}) => documentResponse(event.method, body, init, vary);
    if (!['GET', 'HEAD'].includes(event.method)) return reply('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    try {
      const input = { event, url: getRequestURL(event) };
      const access = await view.authorize?.(input);
      // A miscomposed H3 callback may commit a denial and return undefined. Never load after it.
      if (event.handled || event.node.res.headersSent) return;
      if (access instanceof Response) return reply(access.body, access);
      const selection = negotiateRepresentation ? negotiate(rawAccept(event)) : 'html';
      if (selection === 'html' && html) return html();
      if (selection !== 'markdown') return reply(selection === 400 ? 'Bad Request' : 'Not Acceptable', { status: selection === 400 ? 400 : 406 });
      const data = await view.load({ ...input, access: access as Access });
      if (event.handled || event.node.res.headersSent) return;
      if (data instanceof Response) return reply(data.body, data);
      return reply(await view.render(data), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
    } catch (error) {
      if (isError(error) && error.statusCode >= 400 && error.statusCode < 500) throw error;
      return genericError(event, vary);
    }
  };
  return Object.assign(handler, { vary });
}
