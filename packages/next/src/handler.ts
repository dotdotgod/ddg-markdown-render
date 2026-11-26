import { negotiate } from './negotiate.js';
import { documentResponse, varyAccept } from './response.js';

export type DocumentContext<Access = unknown> = {
  request: Request;
  params: Record<string, string>;
  access: Access;
};

export type MarkdownView<Data, Access = undefined> = {
  vary?: readonly string[];
  authorize?: (context: Omit<DocumentContext, 'access'>) => Access | Response | Promise<Access | Response>;
  load: (context: DocumentContext<Access>) => Data | Response | Promise<Data | Response>;
  render: (data: Data) => string | Promise<string>;
};

export function createMarkdownHandler<Data, Access = undefined>(view: MarkdownView<Data, Access>) {
  const vary = [...(view.vary ?? [])];
  varyAccept(new Headers(), vary);
  return async (request: Request, context: { params: Promise<Record<string, string>> }) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return documentResponse(request, 'Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } }, vary);
    }
    try {
      const params = await context.params;
      const access = await view.authorize?.({ request, params });
      if (access instanceof Response) return documentResponse(request, access.body, access, vary);
      // Direct internal-route requests still negotiate and authorize before loading data.
      const selection = negotiate(request.headers.get('accept'));
      if (selection !== 'markdown') {
        return documentResponse(request, selection === 400 ? 'Bad Request' : 'Not Acceptable', {
          status: selection === 400 ? 400 : 406,
        }, vary);
      }
      const data = await view.load({ request, params, access: access as Access });
      if (data instanceof Response) return documentResponse(request, data.body, data, vary);
      const body = await view.render(data);
      return documentResponse(request, body, { status: 200, headers: { 'content-type': 'text/markdown; charset=utf-8' } }, vary);
    } catch {
      return documentResponse(request, 'Internal Server Error', { status: 500 }, vary);
    }
  };
}
