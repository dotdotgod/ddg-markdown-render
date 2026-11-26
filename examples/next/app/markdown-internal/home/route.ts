import { createMarkdownHandler } from '@dotdotgod/markdown-render-next';
import { homeView } from '../../markdown';

export const dynamic = 'force-dynamic';
export const GET = createMarkdownHandler({ ...homeView, vary: ['X-Example'] });
export const HEAD = GET;
