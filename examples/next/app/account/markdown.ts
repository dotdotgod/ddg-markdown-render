import { authorizeExample } from '../../lib/auth';
import { loadAccount } from '../../lib/content';
import { escapeMarkdownText, type DocumentContext } from '@dotdotgod/markdown-render-next';

export const accountView = {
  authorize: ({ request }: Omit<DocumentContext, 'access'>) => {
    const access = authorizeExample(request.headers);
    if (access instanceof Response) return access;
    if (request.headers.get('x-example-view-deny') === '1') return new Response('View access denied', { status: 403 });
    return access;
  },
  load: ({ access }: DocumentContext<{ user: string }>) => loadAccount(access.user),
  render: (data: ReturnType<typeof loadAccount>) => '# ' + escapeMarkdownText(data.title) + '\n\n' + escapeMarkdownText(data.message) + '\n',
};
