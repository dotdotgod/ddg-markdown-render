import { createMarkdownHandler, escapeMarkdownText, type MarkdownHandler } from '@dotdotgod/markdown-render-astro';
import type { APIContext } from 'astro';
import { loadHome, loadPost, loadAccount } from './lib/content';
import { authorizeView } from './lib/auth';

const render = (data: { title: string; description: string }) => '# ' + escapeMarkdownText(data.title) + '\n\n' + escapeMarkdownText(data.description) + '\n';
const home = createMarkdownHandler({ load: loadHome, render, vary: ['X-Example'] });
const post = createMarkdownHandler({
  load: loadPost,
  render: data => render(data) + '\nQuery: ' + escapeMarkdownText(data.query) + '\n',
});
const account = createMarkdownHandler({ authorize: authorizeView, load: loadAccount, render });
const hostAccount = createMarkdownHandler({ load: loadAccount, render });
const error = createMarkdownHandler({ load: () => { throw new Error('SECRET loader'); }, render });
const wildcard = createMarkdownHandler({ load: loadHome, render, vary: ['*'] });

export function resolveDocument(context: APIContext): MarkdownHandler | null | undefined {
  const path = context.url.pathname;
  if (path === '/') return home;
  if (/^\/posts\/[^/]+$/.test(path)) return post;
  if (path === '/account') return account;
  if (path === '/host-account') return hostAccount;
  if (path === '/html-only') return null;
  if (path === '/error') return error;
  if (path === '/wildcard') return wildcard;
}
