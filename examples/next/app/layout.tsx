import type { ReactNode } from 'react';
import Link from 'next/link';

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>
    <nav aria-label="Examples"><Link href="/">Home</Link>{' · '}
      <Link href="/posts/hello-world">Post</Link>{' · '}
      <Link href="/html-only">HTML only</Link>
    </nav>
    <main>{children}</main>
  </body></html>;
}
