# Agent OAuth and Bearer tokens

Use OAuth/Bearer when an agent needs a credential separate from a browser session.
The host supplies the authorization server, credential verification and document
permissions. Connect that policy through the library's hooks. This project has
not implemented or verified a provider integration.

## Host implementation

1. Select an existing authorization server and supported OAuth SDK. Configure client
   registration, consent, redirect validation and the flow suitable for the client.
   User-delegated public clients typically use authorization code with Proof Key
   for Code Exchange (PKCE). Use the SDK and follow provider/protocol requirements.
2. Define a canonical document resource identifier, its expected token audience
   and a least-privilege scope, for example `documents:read`. This scope name
   is a host example, not a library API.
3. Issue short-lived access tokens for that resource. The host owns renewal,
   revocation, storage, consent, auditing and rate limits; none belong in a view renderer.
4. Verify every token with the provider's trusted SDK/library. For JSON Web Tokens
   (JWTs), check the signature, allowed algorithm, configured issuer, intended
   audience and time claims. For opaque tokens, use provider verification or
   introspection. Decoding claims alone does not verify a token; reject
   invalid or expired tokens.
5. Check required scopes and the current user's actual document/tenant permissions.
   Scope possession alone must not grant access to another user's document.
6. Connect this host policy to both the public entrypoint and direct internal
   handler/data boundary, using the [existing authorize/load hooks](README.md#current-nextjs-hook).
   Allow the agent credential in any earlier host Proxy policy as well.

## Request shape

Send the host-issued document access token in the Authorization header:

```http
GET /posts/hello-world HTTP/1.1
Host: example.com
Accept: text/markdown
Authorization: Bearer <document-access-token>
```

Use HTTPS outside loopback development. Never put tokens in query parameters,
Markdown, error messages or logs. Use the access token, not an ID token, refresh
token or MCP session identifier. A refresh token is sent only to its intended
renewal endpoint, not to document URLs.

## Credential and response policy

- For an explicit Authorization header, validate or reject it. Do not silently use
  a cookie or anonymous access after a bad Bearer token. Define precedence when
  more than one credential is present; do not combine different users' privileges.
- Missing or invalid tokens normally receive 401 and an appropriate WWW-Authenticate
  challenge. Insufficient scopes/permissions normally receive 403. A host may conceal
  resource existence intentionally; do not let the renderer change that policy.
- If the host adopts OAuth Protected Resource Metadata (RFC 9728), advertise its
  actual authorization server and resource. The library does not generate metadata,
  register clients or perform automatic OAuth discovery for a fetching agent.
- Preserve host rejection bodies, challenges and security headers. Returning a
  Response from authorize prevents the view's load and render from running.
- Give `load` only the verified identity/permission grant; return only fields safe
  for `render`. Keep credentials and the access context out of template output.
- Keep private responses private, no-store. Short expiry limits token exposure;
  revocation does not recover content already downloaded.

A client doing ordinary web fetches must explicitly support sending the appropriate
credential. Having an authenticated browser or MCP connection does not make that
credential automatically available to its generic HTTP fetch tool.

## Relationship to MCP

The MCP server and document API can share an identity provider and permission
logic while using resource-specific access tokens. A token intended only for
`/mcp` must not be sent to document URLs merely because the issuer or domain
matches. [MCP Resource integration](MCP_RESOURCE.md) explains that boundary and
how to read Markdown without an additional web credential.

## Verify before use

Test missing, malformed, expired and revoked tokens; wrong issuer/audience; invalid
signature; insufficient scope; tenant/document permission changes; conflicting
cookie/Bearer identities; direct internal access; and token redaction. Ensure
rejection happens before protected loading. See the [acceptance checklist](../test/NEXTJS.md#host-authentication-acceptance-checklist).

## References

- [Bearer token usage (RFC 6750)](https://www.rfc-editor.org/rfc/rfc6750.html)
- [Resource indicators (RFC 8707)](https://www.rfc-editor.org/rfc/rfc8707.html)
- [Protected Resource Metadata (RFC 9728)](https://www.rfc-editor.org/rfc/rfc9728.html)
