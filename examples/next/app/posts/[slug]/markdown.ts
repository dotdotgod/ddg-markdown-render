import { loadPost } from '../../../lib/content';
import { escapeMarkdownText, type DocumentContext } from '@dotdotgod/markdown-render-next';

export const postView = {
  load: ({ request, params }: DocumentContext) => loadPost(params.slug ?? '', new URL(request.url).searchParams.get('q') ?? '')
    ?? new Response('Not Found', { status: 404 }),
  render: (data: NonNullable<ReturnType<typeof loadPost>>) => '# ' + escapeMarkdownText(data.title)
    + '\n\n' + escapeMarkdownText(data.description) + '\n\nQuery: ' + escapeMarkdownText(data.query) + '\n',
};
