# Local reader example

Run with the repository's approved Node 22.23.4+ (<23) and pnpm:

```sh
pnpm dev:reader
```

Open `http://127.0.0.1:4318/document` and select **Read as Markdown**.
The example uses the existing Next package's pure `negotiate` engine at the same URL;
it is a standard Node HTTP fixture, not a claim to certify Next's final Vary behavior.
The existing server adapters and published alpha packages are unchanged.

## Scenarios

- `/document`: public Markdown with headings, table, task list, code, image and inert HTML text.
- `/protected`: Markdown requires the demo HttpOnly session cookie; HTML stays accessible to sign in.
- `/login` and `/logout`: set/clear demo cookie, then return to `/protected`.
- `/unsupported`: HTML-only negotiation returns 406 for Markdown.
- `/slow`: delayed Markdown for close/reopen/navigation checks.
- `/oversize`: 65537 bytes, deliberately over the reader's 64KiB limit.
- `/redirect`: Markdown redirects, which the reader deliberately rejects.
- **Change URL without reloading**: exercise stale document cleanup while reader is open
  (through browser history controls or programmatic navigation; background UI is inert during a modal).

Demo sessions are not production authentication. Do not expose this server publicly.
External images load by default and can reveal IP, their URL identifiers and browser-permitted cookies.
No proxy, document persistence or analytics is added.

## Site installation

Bundle the local workspace package with your application:

```js
import { openMarkdownReader } from '@dotdotgod/markdown-reader';
document.querySelector('#read').addEventListener('click', () => openMarkdownReader());
```

The function only requests the current HTTP(S) page; there is no arbitrary URL API.
Self-host the resulting script. npm publication, CDN hosting and deployments are not part of this work.
See `packages/reader/README.md` for bounds and policy limitations.
