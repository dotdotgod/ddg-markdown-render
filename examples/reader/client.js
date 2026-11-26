import { openMarkdownReader } from '@dotdotgod/markdown-reader';
document.querySelector('#read').addEventListener('click', () => openMarkdownReader());
document.querySelector('#navigate').addEventListener('click', () => {
  history.pushState(null, '', '/document?changed=1');
  document.querySelector('#location').textContent = location.pathname + location.search;
});
