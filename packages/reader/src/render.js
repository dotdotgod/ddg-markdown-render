import MarkdownIt from 'markdown-it';
import { tasklist } from '@mdit/plugin-tasklist';
import { ReaderError, documentURL } from './network.js';

const parser = new MarkdownIt({ html: false, linkify: false, typographer: false, maxNesting: 20 }).use(tasklist, { label: false });
const tags = {
  paragraph_open: 'p', heading_open: null, blockquote_open: 'blockquote',
  bullet_list_open: 'ul', ordered_list_open: 'ol', list_item_open: 'li',
  em_open: 'em', strong_open: 'strong', s_open: 's', link_open: 'a',
  table_open: 'table', thead_open: 'thead', tbody_open: 'tbody', tr_open: 'tr', th_open: 'th', td_open: 'td'
};

function safeURL(value, base) {
  try {
    const url = new URL(value, base);
    return ['http:', 'https:'].includes(url.protocol) ? url : null;
  } catch { return null; }
}

export function renderMarkdown(document, markdown, url, isCurrent = () => true) {
  const tokens = parser.parse(markdown, {});
  let count = 0;
  let nodes = 1;
  function countTokens(items) {
    for (const token of items) {
      if (++count > 20000) throw new ReaderError('tokens');
      // Reject the parser ceiling: markdown-it may omit deeper content there.
      if (token.nesting === 1 && token.level >= 19) throw new ReaderError('nesting');
      if (token.type !== 'inline' && token.nesting !== -1) nodes += ['fence', 'code_block'].includes(token.type) ? 3 : token.type === 'code_inline' ? 2 : 1;
      if (nodes > 20000) throw new ReaderError('nodes');
      if (token.children) countTokens(token.children);
    }
  }
  countTokens(tokens);
  const fragment = document.createDocumentFragment();
  const stack = [fragment];
  const headings = new Map();
  const localLinks = [];
  let headingNumber = 0;
  function append(element) { stack.at(-1).append(element); }
  function text(value) { append(document.createTextNode(value)); }
  function render(items) {
    for (let i = 0; i < items.length; i++) {
      const token = items[i];
      if (token.type === 'inline') { render(token.children || []); continue; }
      if (token.nesting === -1) { stack.pop(); continue; }
      if (Object.hasOwn(tags, token.type)) {
        let tag = tags[token.type];
        if (token.type === 'heading_open') tag = /^h[1-6]$/.test(token.tag) ? token.tag : 'p';
        const element = document.createElement(tag);
        if (token.type === 'table_open') {
          element.setAttribute('tabindex', '0');
          element.setAttribute('aria-label', '표, 가로 스크롤 가능');
        }
        if (token.type === 'heading_open') {
          const title = (items[i + 1]?.children || []).map(child => child.content).join('');
          const slug = title.toLowerCase().trim().replace(/[^\p{L}\p{N}_\s-]/gu, '').replace(/\s+/g, '-');
          let unique = slug;
          let suffix = 1;
          while (headings.has(unique)) unique = `${slug}-${suffix++}`;
          element.id = `reader-heading-${++headingNumber}`;
          headings.set(unique, element);
        }
        if (token.type === 'ordered_list_open') {
          const start = token.attrGet('start');
          if (start && /^\d+$/.test(start)) element.setAttribute('start', start);
        }
        if (token.type === 'link_open') {
          const target = safeURL(token.attrGet('href'), url);
          if (target) {
            element.setAttribute('referrerpolicy', 'no-referrer');
            element.setAttribute('rel', 'noopener noreferrer');
            if (target.hash && documentURL(target.href) === url) localLinks.push([element, target.hash]);
            else element.setAttribute('href', target.href);
            element.addEventListener('click', event => { if (!isCurrent()) event.preventDefault(); });
          }
        }
        append(element);
        stack.push(element);
      } else if (token.type === 'text' || token.type === 'html_inline' || token.type === 'html_block') text(token.content);
      else if (token.type === 'softbreak') text('\n');
      else if (token.type === 'hardbreak' || token.type === 'hr') append(document.createElement(token.type === 'hr' ? 'hr' : 'br'));
      else if (token.type === 'code_inline' || token.type === 'code_block' || token.type === 'fence') {
        const code = document.createElement('code');
        code.textContent = token.content;
        if (token.type === 'code_inline') append(code);
        else {
          const pre = document.createElement('pre');
          pre.setAttribute('role', 'region');
          pre.setAttribute('tabindex', '0');
          pre.setAttribute('aria-label', '코드, 가로 스크롤 가능');
          pre.append(code); append(pre);
        }
      } else if (token.type === 'checkbox_input') {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.disabled = true;
        checkbox.checked = token.attrGet('checked') !== null;
        checkbox.setAttribute('aria-label', checkbox.checked ? 'Completed task' : 'Incomplete task');
        append(checkbox);
      } else if (token.type === 'image') {
        const alt = (token.children || []).map(child => child.content).join('');
        const target = safeURL(token.attrGet('src'), url);
        if (!target) { text(alt); continue; }
        const image = document.createElement('img');
        image.setAttribute('alt', alt);
        image.setAttribute('referrerpolicy', 'no-referrer');
        image.setAttribute('loading', 'lazy');
        image.addEventListener('error', () => image.replaceWith(document.createTextNode(alt)), { once: true });
        image.setAttribute('src', target.href);
        append(image);
      } else throw new ReaderError('unsupported');
    }
  }
  render(tokens);
  for (const [anchor, hash] of localLinks) {
    let slug;
    try { slug = decodeURIComponent(hash.slice(1)); } catch { continue; }
    const heading = headings.get(slug);
    if (!heading) continue;
    anchor.setAttribute('href', `#${heading.id}`);
    anchor.addEventListener('click', event => { event.preventDefault(); if (isCurrent()) heading.scrollIntoView({ block: 'start' }); });
  }
  return fragment;
}
