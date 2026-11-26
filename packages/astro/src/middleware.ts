import type { APIContext, MiddlewareHandler, MiddlewareNext } from 'astro';
import type { MarkdownHandler } from './handler.js';
import { negotiate } from './negotiate.js';
import { documentResponse, varyAccept } from './response.js';

export type MarkdownMiddlewareOptions = {
  /** undefined: unregistered; null: registered HTML-only; handler: both views. Keep registration free of protected data loading. */
  resolve: (context: APIContext) => MarkdownHandler | null | undefined;
  /** All host policy must be inside this middleware, not before the returned wrapper. */
  host?: MiddlewareHandler;
  vary?: readonly string[];
};

export function createMarkdownMiddleware({ resolve, host = (_context, next) => next(), vary = [] }: MarkdownMiddlewareOptions): MiddlewareHandler {
  const fields = [...vary];
  varyAccept(new Headers(), fields);
  async function runHost(context: APIContext, next: MiddlewareNext): Promise<Response> {
    const response = await host(context, next);
    if (!(response instanceof Response)) throw new TypeError('Host middleware must return a Response');
    return response;
  }
  return async (context, next) => {
    if (!['GET', 'HEAD'].includes(context.request.method)) return runHost(context, next);
    let route: MarkdownHandler | null | undefined;
    let declared = fields;
    try {
      route = resolve(context);
      if (route !== undefined) {
        declared = [...fields, ...(route?.vary ?? [])];
        // Keep host denials inside the finalizer; select the representation only after host policy calls next.
        const response = await runHost(context, async () => {
          const selection = negotiate(context.request.headers.get('accept'), route !== null);
          if (typeof selection === 'number') {
            return new Response(selection === 400 ? 'Bad Request' : 'Not Acceptable', { status: selection });
          }
          return selection === 'markdown' && route ? route(context) : next();
        });
        return documentResponse(context.request, response.body, response, declared);
      }
    } catch {
      return documentResponse(context.request, 'Internal Server Error', { status: 500 }, declared);
    }
    return runHost(context, next);
  };
}
