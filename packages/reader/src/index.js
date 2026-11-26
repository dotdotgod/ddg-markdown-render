import { documentURL, fetchMarkdown } from './network.js';
import { renderMarkdown } from './render.js';

const instances = new WeakMap();
const notices = new WeakMap();
const messages = {
  login: '원래 사이트에서 로그인한 뒤 다시 열어주세요.',
  forbidden: '이 문서를 읽을 권한이 없습니다.', missing: '문서를 찾을 수 없습니다.',
  unsupported: 'Markdown을 지원하지 않거나 로그인이 필요한 페이지입니다.',
  server: '서버 오류로 문서를 불러오지 못했습니다.', status: '완전한 Markdown 문서 응답이 아닙니다.',
  encoding: 'UTF-8 문서만 지원합니다.', size: '문서가 64KiB 제한을 초과했습니다.',
  nesting: '문서가 지원하는 중첩 깊이를 초과했습니다.',
  nodes: '문서가 표시 가능한 요소 수를 초과했습니다.',
  tokens: '문서가 표시 가능한 토큰 수를 초과했습니다.', timeout: '문서를 불러오는 시간이 초과되었습니다.',
  scheme: 'HTTP 또는 HTTPS 페이지에서 열어주세요.',
  transport: '네트워크 또는 사이트 정책으로 불러오지 못했습니다.'
};
const stylesheet = `
:host { all: initial; color-scheme: light; }
* { box-sizing: border-box; }
dialog { position: fixed; inset: 0 0 0 auto; margin: 0; padding: 0; border: 0; width: min(48rem,60vw); max-width: 100vw; height: 100%; height: 100dvh; max-height: none; background: #faf9f6; color: #242622; font: 18px/1.7 system-ui,sans-serif; }
dialog::backdrop { background: rgb(0 0 0 / .48); }
.shell { display: flex; flex-direction: column; height: 100%; min-height: 0; }
header { flex: none; padding: max(16px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) 16px 20px; border-bottom: 1px solid #d8dbd3; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
h2 { margin: 0; font-size: 18px; } .source,.privacy { margin: 6px 0 0; font-size: 13px; overflow-wrap: anywhere; }
button { min-width: 44px; min-height: 44px; padding: 8px 14px; border: 1px solid #797d74; border-radius: 4px; font: inherit; font-size: 15px; background: #fff; color: #242622; cursor: pointer; }
button:focus-visible,a:focus-visible,pre:focus-visible,table:focus-visible { outline: 3px solid #2366a8; outline-offset: 3px; }
section { overflow-y: auto; overflow-x: hidden; padding: 24px max(24px,env(safe-area-inset-right)) max(32px,env(safe-area-inset-bottom)) 24px; min-height: 0; }
article { max-width: 68ch; margin-inline: auto; overflow-wrap: anywhere; }
article h1,article h2,article h3,article h4,article h5,article h6 { line-height: 1.25; margin: 1.6em 0 .6em; } article h1 { font-size: 2em; } article h2 { font-size: 1.5em; }
a { color: #155c9b; text-decoration: underline; } img { max-width: 100%; height: auto; } pre,table { max-width: 100%; overflow-x: auto; } pre { padding: 16px; background: #eeede8; white-space: pre; } code { font-family: ui-monospace,monospace; font-size: .88em; } table { display: block; border-collapse: collapse; } th,td { border: 1px solid #b7baaf; padding: 8px 12px; } blockquote { margin-inline: 0; padding-inline-start: 20px; border-inline-start: 3px solid #9da393; }
[hidden] { display: none !important; }
@media(max-width:48rem) { dialog { width: 100%; font-size: 16px; } section { padding-inline: 20px; } }
`;

function clearNotice(document) {
  const clear = notices.get(document);
  if (clear) { clear(); notices.delete(document); }
}
function navigationNotice(document, window) {
  clearNotice(document);
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.textContent = '페이지가 변경되었습니다. Markdown 읽기를 다시 열어주세요.';
  root.append(status);
  (document.body || document.documentElement).append(host);
  const clear = () => { host.remove(); window.removeEventListener('pagehide', clear); notices.delete(document); };
  notices.set(document, clear);
  window.addEventListener('pagehide', clear, { once: true });
}

/** Open the current HTTP(S) document in a temporary Markdown reader. */
export function openMarkdownReader() {
  const document = globalThis.document;
  const window = document.defaultView;
  clearNotice(document);
  const existing = instances.get(document);
  if (existing) { existing.focus(); return; }
  let previousFocus = document.activeElement;
  while (previousFocus?.shadowRoot?.activeElement) previousFocus = previousFocus.shadowRoot.activeElement;
  const previousOverflow = document.documentElement.style.overflow;
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  const host = document.createElement('div');
  host.setAttribute('data-markdown-reader', '');
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = stylesheet;
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'reader-title');
  const shell = document.createElement('div'); shell.className = 'shell';
  const header = document.createElement('header');
  const top = document.createElement('div'); top.className = 'top';
  const title = document.createElement('h2'); title.id = 'reader-title'; title.textContent = 'Markdown reader';
  const closeButton = document.createElement('button'); closeButton.type = 'button'; closeButton.textContent = '닫기'; closeButton.setAttribute('data-close', '');
  const source = document.createElement('p'); source.className = 'source';
  const privacy = document.createElement('p'); privacy.className = 'privacy'; privacy.textContent = '외부 이미지는 제공 서버에 연결되며 IP 등이 전달될 수 있습니다.';
  const main = document.createElement('section');
  main.setAttribute('aria-label', '문서 읽기');
  const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = '다시 시도'; retry.setAttribute('data-retry', ''); retry.hidden = true;
  const article = document.createElement('article');
  top.append(title, closeButton); header.append(top, source, privacy); main.append(status, retry, article); shell.append(header, main); dialog.append(shell); root.append(style, dialog);
  (document.body || document.documentElement).append(host);
  let closed = false;
  let generation = 0;
  let controller;
  let timer;
  let interval;
  let url;
  function stopRequest() {
    ++generation;
    controller?.abort();
    window.clearTimeout(timer);
  }
  function close(changed = false) {
    if (closed) return;
    closed = true;
    stopRequest();
    window.clearInterval(interval);
    window.removeEventListener('popstate', checkNavigation);
    window.removeEventListener('pagehide', pagehide);
    document.removeEventListener('visibilitychange', checkNavigation);
    window.navigation?.removeEventListener('currententrychange', checkNavigation);
    article.replaceChildren();
    dialog.close();
    host.remove();
    instances.delete(document);
    document.documentElement.style.overflow = previousOverflow;
    window.scrollTo?.(scrollX, scrollY);
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    if (changed) navigationNotice(document, window);
  }
  function checkNavigation() {
    let current;
    try { current = documentURL(window.location.href); } catch { close(true); return false; }
    if (url && current !== url) { close(true); return false; }
    return !closed;
  }
  function current(id) { return !closed && generation === id && checkNavigation(); }
  function error(code) {
    main.setAttribute('aria-busy', 'false');
    status.textContent = messages[code] || messages.transport;
    retry.hidden = false;
  }
  async function load() {
    stopRequest();
    article.replaceChildren();
    retry.hidden = true;
    main.setAttribute('aria-busy', 'true');
    status.textContent = 'Markdown 문서를 불러오는 중…';
    try { url = documentURL(window.location.href); }
    catch { error('scheme'); return; }
    source.textContent = new URL(url).host;
    controller = new AbortController();
    const id = generation;
    timer = window.setTimeout(() => {
      if (!current(id)) return;
      stopRequest();
      error('timeout');
    }, 15000);
    try {
      const markdown = await fetchMarkdown(url, controller.signal, window.fetch.bind(window));
      // Recheck now, not just on the bounded navigation polling tick.
      if (!current(id)) return;
      window.clearTimeout(timer);
      const content = renderMarkdown(document, markdown, url, checkNavigation);
      if (!current(id)) return;
      article.replaceChildren(content);
      main.setAttribute('aria-busy', 'false');
      status.textContent = markdown.trim() ? '' : '표시할 내용이 없습니다.';
    } catch (failure) {
      if (!current(id)) return;
      window.clearTimeout(timer);
      controller.abort();
      error(failure.code);
    }
  }
  function pagehide() { close(); clearNotice(document); }
  instances.set(document, { focus: () => { if (checkNavigation()) closeButton.focus(); } });
  closeButton.addEventListener('click', () => close());
  retry.addEventListener('click', () => { if (checkNavigation()) void load(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  });
  window.addEventListener('popstate', checkNavigation);
  window.addEventListener('pagehide', pagehide);
  document.addEventListener('visibilitychange', checkNavigation);
  window.navigation?.addEventListener('currententrychange', checkNavigation);
  interval = window.setInterval(checkNavigation, 250);
  try { dialog.showModal(); }
  catch (failure) { close(); throw failure; }
  document.documentElement.style.overflow = 'hidden';
  closeButton.focus();
  void load();
}
