// Demo identities only: this is not production authentication or a token issuer.
export function authorizeExample(headers: Headers): { user: string } | Response {
  const user = headers.get('x-example-user');
  if (user !== 'alice' && user !== 'bob') {
    return new Response('Host access denied', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Example realm="local-demo"', 'X-Host-Denial': 'preserved' },
    });
  }
  return { user };
}
