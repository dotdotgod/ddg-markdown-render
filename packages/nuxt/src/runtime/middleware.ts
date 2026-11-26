import { defineEventHandler, getRequestHeader, getRequestURL, getResponseHeader, isError, type H3Event } from 'h3';
import { negotiate } from './negotiate.js';
import { rawAccept, type MarkdownHandler } from './handler.js';
import { documentPolicy, documentResponse, genericError, varyAccept, type DocumentEvent } from './response.js';

export type MarkdownMiddlewareOptions = {
  /** Pure registration only: undefined is unregistered; null is HTML-only. */
  resolve: (event: H3Event) => MarkdownHandler | null | undefined;
  /** Compose all host policy here; return/await next only after granting access. Return Response to deny. */
  host?: (event: H3Event, next: () => Promise<unknown>) => unknown | Promise<unknown>;
  vary?: readonly string[];
};

export function createMarkdownMiddleware({ resolve, host = (_event, next) => next(), vary = [] }: MarkdownMiddlewareOptions) {
  const fields = Object.freeze([...vary]);
  varyAccept(new Headers(), fields);
  return defineEventHandler(async (event: DocumentEvent) => {
    const prefetch = getRequestHeader(event, 'purpose') === 'prefetch' || getRequestHeader(event, 'sec-purpose')?.includes('prefetch');
    const payload = /\/_payload\.(?:json|js)$/.test(getRequestURL(event).pathname);
    if (!['GET', 'HEAD'].includes(event.method)) return host(event, async () => undefined);
    let declared: readonly string[] = fields;
    let continuation: Promise<unknown> | undefined;
    let multiple = false;
    try {
      const route = resolve(event);
      if (route === undefined) return host(event, async () => undefined);
      declared = [...fields, ...(route?.vary ?? [])];
      event.context[documentPolicy] = { vary: declared };
      const response = await host(event, () => {
        if (continuation) { multiple = true; return continuation; }
        event.context[documentPolicy]!.existingVary = String(getResponseHeader(event, 'vary') ?? '');
        continuation = Promise.resolve().then(() => {
          if (event.handled || event.node.res.headersSent) return;
          if (route) return route(event, () => undefined, !prefetch && !payload);
          if (prefetch || payload) return;
          const selection = negotiate(rawAccept(event), false);
          return selection === 'html' ? undefined : documentResponse(event.method, selection === 400 ? 'Bad Request' : 'Not Acceptable', { status: selection === 400 ? 400 : 406 });
        });
        // Observe rejection immediately if an async host does not return/await next.
        void continuation.catch(() => undefined);
        return continuation;
      });
      // Await even a fire-and-forget next(): never lose a delayed denial/error or leave protected work running.
      const selected = await continuation;
      if (event.handled || event.node.res.headersSent) return;
      if (multiple) throw new TypeError('Host continuation called more than once');
      if (!continuation && !(response instanceof Response)) throw new TypeError('Host policy must return a Response or call next');
      if (response instanceof Response && response !== selected) {
        // Host policy may add a denial, but must never replace a selected view response with success.
        if (response.status >= 300) return response;
        if (selected instanceof Response) return selected;
        throw new TypeError('Host cannot replace its continuation with a success response');
      }
      return selected ?? response;
    } catch (error) {
      // A host throwing after next() still owns its outstanding continuation until it settles.
      await continuation?.catch(() => undefined);
      event.context[documentPolicy] ??= { vary: declared };
      if (isError(error) && error.statusCode >= 400 && error.statusCode < 500) throw error;
      return genericError(event, declared);
    }
  });
}
