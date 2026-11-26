import { createMarkdownHandler } from '@dotdotgod/markdown-render-next';
import { postView } from '../../../posts/[slug]/markdown';

export const dynamic = 'force-dynamic';
export const GET = createMarkdownHandler({ ...postView, vary: ['X-Example'] });
export const HEAD = GET;
