# Existing web sessions

Use the host's existing session system for trusted session clients. Apply the
same login and document permissions to HTML and Markdown. The host supplies
the production session implementation; this guide explains where to connect it.

## Host implementation

1. Verify the session server-side with the host's framework/auth SDK. Check expiry
   and revocation, then resolve the current user and tenant. A caller-supplied
   user ID in a header, query or unsigned cookie is not proof of identity.
2. Check the same document permissions used by HTML before loading protected
   content. Read only the access metadata needed to make that decision first.
3. Return a minimal verified grant from `authorize`, or return the host's rejection
   `Response`. Scope the subsequent loader to that grant.
4. Protect both the public document path and the directly accessible internal
   Markdown endpoint. Keep access checks at the data boundary as well as any
   convenient Proxy guard; matcher exclusions must not expose private data.
5. Export the handler as GET and HEAD. For both success and denial, HEAD must
   retain GET's status and authentication headers and omit the response body.

See the [shared hook wiring and composition rules](README.md#current-nextjs-hook).
The hook receives the request and route parameters, not a verified session or
Proxy context. Omit it only when the protected loader independently enforces host
policy. The library neither requires a public/protected declaration nor infers it.

## Browser and agent behavior

- Normal same-origin browser requests can use the host's existing cookie session.
  Keep session cookies Secure and HttpOnly with the host's appropriate SameSite policy.
- Markdown does not inherit extra permissions from HTML, a URL rewrite or a logged-in
  browser elsewhere. Each request needs valid credentials and a resource permission check.
- Do not ask users to copy browser session cookies into agents. Prefer a separately
  scoped agent credential when the client is not a trusted browser-session client;
  see [OAuth / Bearer](OAUTH_BEARER.md).
- Cookie-authenticated management actions such as issuing or revoking agent tokens
  need the host's CSRF protection. The renderer does not implement those actions.

## Rejection behavior

The host chooses its rejection policy: 401 with an appropriate challenge, 403,
concealment 404 or an intentional login redirect. The library does not force a
Bearer challenge or login redirect. For automated clients, a machine-readable
401/403 response is usually clearer than a login HTML page returned as success.
Representation selection must never initiate login automatically.

An earlier host denial remains final. If the host accepts only cookies, update
that policy before adding agent tokens. An OAuth `authorize` hook cannot
override an earlier cookie-only denial.

## What the example proves

The [account example](../../examples/next/app/account/markdown.ts) uses
[host demo authorization](../../examples/next/lib/auth.ts) and an additional
Markdown view gate before loading data. The [HTML page](../../examples/next/app/account/page.tsx)
also checks access before loading. The [host Proxy](../../examples/next/proxy.ts)
protects the public and internal account paths.

`x-example-user` selects alice or bob without verifying a session. Any client
can set it; do not use it as production authentication or serve real private data.
The example demonstrates authorization ordering, not session verification or
reuse of verified middleware context.

## Verify before use

Test missing, expired and revoked sessions, cross-user/tenant document IDs, direct
internal access, RSC/prefetch paths, authorization exceptions, HEAD denials, and
alternating user requests. Denial must prevent protected loading and rendering.
See the [acceptance checklist](../test/NEXTJS.md#host-authentication-acceptance-checklist).
