import { createMarkdownHandler } from '@dotdotgod/markdown-render-next';
import { accountView } from '../../account/markdown';

export const dynamic = 'force-dynamic';
export const GET = createMarkdownHandler({ ...accountView, vary: ['X-Example'] });
export const HEAD = GET;
