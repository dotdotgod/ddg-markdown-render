import type { APIContext } from 'astro';
import { negotiate } from './negotiate.js';
import { documentResponse, varyAccept } from './response.js';

export type DocumentContext<Access = unknown> = Pick<APIContext, 'request' | 'params' | 'locals' | 'url' | 'cookies'> & { access: Access };
export type MarkdownView<Data, Access = undefined> = {
  vary?: readonly string[];
  authorize?: (context: Omit<DocumentContext, 'access'>) => Access | Response | Promise<Access | Response>;
  load: (context: DocumentContext<Access>) => Data | Response | Promise<Data | Response>;
  render: (data: Data) => string | Promise<string>;
};
export type MarkdownHandler = ((context: APIContext) => Promise<Response>) & { readonly vary: readonly string[] };

export function createMarkdownHandler<Data, Access = undefined>(view: MarkdownView<Data, Access>): MarkdownHandler {
  const vary = Object.freeze([...(view.vary ?? [])]);
  varyAccept(new Headers(), vary);
  const handler = async (context: APIContext): Promise<Response> => {
    const { request, params, locals, url, cookies } = context;
    if (!['GET', 'HEAD'].includes(request.method)) {
      return documentResponse(request, 'Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } }, vary);
    }
    try {
      const input = { request, params, locals, url, cookies };
      const access = await view.authorize?.(input);
      if (access instanceof Response) return documentResponse(request, access.body, access, vary);
      const selection = negotiate(request.headers.get('accept'));
      if (selection !== 'markdown') {
        return documentResponse(request, selection === 400 ? 'Bad Request' : 'Not Acceptable', { status: selection === 400 ? 400 : 406 }, vary);
      }
      const data = await view.load({ ...input, access: access as Access });
      if (data instanceof Response) return documentResponse(request, data.body, data, vary);
      return documentResponse(request, await view.render(data), { status: 200, headers: { 'Content-Type': 'text/markdown; charset=utf-8' } }, vary);
    } catch {
      return documentResponse(request, 'Internal Server Error', { status: 500 }, vary);
    }
  };
  return Object.assign(handler, { vary });
}
