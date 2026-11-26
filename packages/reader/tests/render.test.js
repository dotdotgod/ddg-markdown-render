import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { renderMarkdown } from '../src/render.js';
const render = text => {
  const document = parseHTML('<html></html>').document;
  const container = document.createElement('article');
  container.append(renderMarkdown(document, text, 'https://site.test/docs/page?private=1'));
  return container;
};
test('raw HTML, unsafe links and image attributes remain inert', () => {
  const dom = render('<script>alert(1)</script>\n\n[bad](javascript:alert(1)) ![\" onerror=alert(1)](data:text/html,evil)');
  assert.equal(dom.querySelector('script'), null);
  assert.equal(dom.querySelector('[onerror]'), null);
  assert.equal(dom.querySelector('a'), null);
  assert.equal(dom.querySelector('img'), null);
  assert.match(dom.textContent, /<script>/);
});
test('safe relative resources use document URL, fixed referrer policy and image failure alt', () => {
  const dom = render('[relative](../other) ![alt](./img.png) [external](https://other.test/)');
  const anchors = dom.querySelectorAll('a');
  assert.equal(anchors[0].getAttribute('href'), 'https://site.test/other');
  for (const anchor of anchors) assert.equal(anchor.getAttribute('referrerpolicy'), 'no-referrer');
  const img = dom.querySelector('img');
  assert.equal(img.getAttribute('src'), 'https://site.test/docs/img.png');
  assert.equal(img.getAttribute('referrerpolicy'), 'no-referrer');
  img.dispatchEvent(new (img.ownerDocument.defaultView.Event)('error'));
  assert.equal(dom.querySelector('img'), null);
  assert.match(dom.textContent, /alt/);
});
test('GFM table, strike, task lists, code, headings and local fragments', () => {
  const dom = render('# Hello\n\n# Hello\n\n[go](#hello)\n\n- [x] done\n- [ ] pending\n\n~~old~~\n\n| a | b |\n| - | - |\n| c | d |\n\n```js\n<script>\n```');
  assert.equal(dom.querySelectorAll('table').length, 1);
  for (const element of dom.querySelectorAll('pre,table')) {
    assert.equal(element.getAttribute('tabindex'), '0');
    assert.equal(element.getAttribute('aria-label'), element.localName === 'pre' ? '코드, 가로 스크롤 가능' : '표, 가로 스크롤 가능');
  }
  assert.equal(dom.querySelector('pre').getAttribute('role'), 'region');
  assert.equal(dom.querySelector('s').textContent, 'old');
  const boxes = dom.querySelectorAll('input');
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].disabled, true);
  assert.equal(boxes[0].checked, true);
  assert.equal(boxes[1].checked, false);
  assert.equal(dom.querySelector('code').textContent, '<script>\n');
  assert.notEqual(dom.querySelectorAll('h1')[0].id, dom.querySelectorAll('h1')[1].id);
  let scrolled = false;
  dom.querySelector('h1').scrollIntoView = () => { scrolled = true; };
  dom.querySelector('a').dispatchEvent(new (dom.ownerDocument.defaultView.Event)('click', { cancelable: true }));
  assert.equal(scrolled, true);
});
test('recursive token ceiling checked before creating any DOM', () => {
  const document = { createDocumentFragment() { assert.fail('DOM created before token check'); } };
  assert.throws(() => renderMarkdown(document, '*x* '.repeat(6000), 'https://site.test/'), { code: 'tokens' });
});
