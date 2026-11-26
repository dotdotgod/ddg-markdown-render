import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { negotiate } from '@dotdotgod/markdown-render-next';

const port = Number(process.env.PORT || 4318);
const markdown = `# A quieter way to read

This page uses the same URL for **HTML and Markdown**. The reader asks the existing negotiation engine for its Markdown representation.

## A small reading test

- Open the reader without leaving the page.
- Close it with Escape or the close button.
- Your existing session stays on this site.

| Representation | Request header |
| --- | --- |
| Markdown | Accept: text/markdown |
| HTML | Accept: text/html |

- [x] Explicit Markdown response
- [ ] Real-device verification

\`\`\`js
fetch(location.href, { headers: { Accept: 'text/markdown' } });
\`\`\`

[Jump to the reading test](#a-small-reading-test)

![A simple landscape](/image.svg)

<script>window.readerUnsafe = true</script>
`;
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Markdown Reader · local example</title><style>
body{margin:0;background:#f4f3ef;color:#242721;font:18px/1.65 system-ui,sans-serif}main{max-width:46rem;margin:10vh auto;padding:2rem}h1{font-size:clamp(2.4rem,5vw,4rem);line-height:1.1;letter-spacing:-.035em}button,a{font:inherit}button{padding:.8rem 1.2rem;background:#263a2d;color:white;border:0;border-radius:.35rem;cursor:pointer}button:focus-visible,a:focus-visible{outline:3px solid #987333;outline-offset:4px}nav{display:flex;flex-wrap:wrap;gap:1rem;margin:2rem 0}a{color:#254c37}small{display:block;margin-top:2rem}</style><main><h1>The page stays.<br>The reading gets quieter.</h1><p>A local example of the same URL serving HTML or explicit Markdown. Open the reader to request the other representation.</p><button id="read">Read as Markdown</button><nav><a href="/document">Public</a><a href="/protected">Session protected</a><a href="/login">Set demo session</a><a href="/logout">Clear session</a><a href="/unsupported">HTML only</a><a href="/slow">Slow response</a><a href="/oversize">Oversize</a><a href="/redirect">Redirect</a></nav><button id="navigate">Change URL without reloading</button><small id="location"></small><p><small>Demo session only; not production authentication. External images in documents contact their providers. No document history or reader analytics are stored.</small></p></main><script type="module" src="/reader.js"></script></html>`;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Accept');
    if (url.pathname === '/reader.js') {
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      res.end(await readFile(new URL('./dist/reader.js', import.meta.url)));
      return;
    }
    if (url.pathname === '/image.svg') {
      res.setHeader('Content-Type', 'image/svg+xml');
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="300" viewBox="0 0 800 300"><rect width="800" height="300" fill="#e6e9dc"/><path d="M0 300L220 65L450 300M300 300L560 90L800 300" fill="#718875"/></svg>');
      return;
    }
    if (url.pathname === '/login' || url.pathname === '/logout') {
      res.setHeader('Set-Cookie', `reader_demo=${url.pathname === '/login' ? 'yes' : ''}; HttpOnly; SameSite=Lax; Path=/${url.pathname === '/logout' ? '; Max-Age=0' : ''}`);
      res.writeHead(302, { Location: '/protected' }); res.end(); return;
    }
    // Host authorization precedes representation negotiation.
    if (url.pathname === '/protected' && !req.headers.cookie?.split(';').some(value => value.trim() === 'reader_demo=yes')) {
      if (req.headers.accept === 'text/markdown') { res.writeHead(401); res.end('Sign in on the original site.'); return; }
    }
    const selection = negotiate(req.headers.accept, url.pathname !== '/unsupported');
    if (typeof selection === 'number') { res.writeHead(selection); res.end(); return; }
    if (selection === 'markdown') {
      if (url.pathname === '/redirect') { res.writeHead(302, { Location: '/document' }); res.end(); return; }
      if (url.pathname === '/slow') await new Promise(resolve => setTimeout(resolve, 2500));
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.end(url.pathname === '/oversize' ? 'x'.repeat(65537) : markdown);
    } else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html);
    }
  } catch { res.writeHead(500); res.end('Local example error'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Reader example http://127.0.0.1:${port}`));
