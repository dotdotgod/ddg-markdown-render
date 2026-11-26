import { loadHome } from '../lib/content';
import { escapeMarkdownText } from '@dotdotgod/markdown-render-next';

export const homeView = {
  load: loadHome,
  render: (data: ReturnType<typeof loadHome>) => '# ' + escapeMarkdownText(data.title) + '\n\n' + escapeMarkdownText(data.description) + '\n',
};
