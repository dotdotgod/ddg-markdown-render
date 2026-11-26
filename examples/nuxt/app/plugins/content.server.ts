import { createError, isError, setResponseStatus } from 'h3';
import { loadDocument, type PageData } from '../../server/lib/content';
export default defineNuxtPlugin(async () => {
  const event = useRequestEvent()!;
  if (event.path === '/framework-missing') throw createError({ statusCode: 404, message: 'Framework missing' });
  if (event.path === '/framework-error') throw new Error('SECRET framework');
  let data: PageData;
  try {
    const result = await loadDocument(event);
    if (result instanceof Response) {
      setResponseStatus(event, result.status);
      data = { title: result.status === 404 ? 'Missing post' : 'Unauthorized', description: '' };
    } else data = result;
  } catch (error) {
    if (isError(error) && error.statusCode >= 400 && error.statusCode < 500) throw error;
    setResponseStatus(event, 500);
    data = { title: 'Internal Server Error', description: '' };
  }
  event.context.example.html++;
  useState('document', () => data);
});
