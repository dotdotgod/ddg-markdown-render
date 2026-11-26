export function loadHome() {
  return { title: 'ddg-markdown-render', description: 'One URL, two explicit representations.' };
}

export function loadPost(slug: string, query: string) {
  if (slug !== 'hello-world') return null;
  return { title: 'Hello, Markdown', slug, query, description: 'Shared data, separate views. 안녕하세요.' };
}

export function loadAccount(user: string) {
  return { title: 'Private account', owner: user, message: 'Private data for ' + user };
}
