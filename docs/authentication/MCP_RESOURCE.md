# Optional MCP Resource integration

Use Model Context Protocol (MCP) Resources when an application already exposes
an MCP server and wants clients to read Markdown over that connection. The host
implements this design with an MCP SDK; this package has no MCP adapter or
verified client compatibility. Ordinary HTML/Markdown HTTP access needs no MCP.

## Recommended request path

```text
MCP client -> MCP transport authorization -> resources/read
           -> host document permission check -> shared authorized loader
           -> shared Markdown renderer -> MCP Resource content (text/markdown)
```

Call the shared host loader and Markdown renderer in-process. The HTTP endpoint
can call the same functions with its own verified access context. Keep transport
wrappers separate while sharing document permissions and rendering; do not make
a loopback HTTP request with the incoming MCP token.

## Host implementation

1. Choose a maintained MCP SDK and a protocol version supported by the target
   clients. Implement MCP authorization at the transport boundary and translate its
   verified identity/scopes into the host's internal access context.
2. Expose selected documents as MCP Resources with `mimeType: text/markdown`.
   Use a host-owned URI scheme when clients cannot fetch documents directly.
   An HTTPS resource URI does not give the client HTTP credentials.
3. Map each requested URI to an allowed document identifier. Reject arbitrary
   remote URLs, unsupported patterns and path traversal, including in resource
   templates. This prevents the reader from becoming a server-side request
   forgery (SSRF) proxy.
4. Authorize the current caller for that document/tenant before protected loading.
   Filter resource listings to authorized entries and recheck every resources/read;
   an earlier listing, connection or session identifier is not a permission grant.
5. Call the shared loader once, then the explicit Markdown renderer. Return only
   its safe text and resource metadata through the SDK's protocol response. Do not
   include credentials or the internal access context.
6. Keep private resource content and any caches isolated by the caller's effective
   permissions. Recheck permissions on subsequent reads; handle denial/errors using
   the selected MCP version and SDK rather than returning private diagnostic data.

`createMarkdownHandler` handles HTTP requests, not MCP `resources/read` calls.
Register the shared loader/renderer with the host's MCP SDK and supply verified
access context there. This package provides neither MCP registration nor
automatic access-context propagation.

## Authorization infrastructure versus token reuse

Protected remote HTTP MCP uses OAuth authorization, discovery and resource-bound
access tokens. Under the cited MCP version, servers expose OAuth Protected
Resource Metadata (RFC 9728). Clients discover the authorization server and
request access tokens for the intended resource. Implement registration, PKCE,
discovery and Bearer challenges through the official specification and SDK.
These requirements apply to the host's MCP integration, not every Markdown endpoint.

MCP and direct HTTP can share accounts, login and an authorization server.
Prefer separate resource-specific tokens. A shared issuer, domain or user does
not authorize token reuse. To treat both interfaces as one protected resource,
the host must explicitly align token targets, metadata, scopes and validation.
This project neither implements nor verifies that model.

An MCP server must not pass its received client token through to a separate
upstream document API. Use a separately issued token valid for that API when an
upstream request is necessary, or call the shared in-process functions with the
verified host context. Validate the intended audience at each resource boundary.
Never disable audience checks to make a shared token work.

MCP Resource access avoids a separate web fetch. A generic fetch tool does not
automatically inherit MCP OAuth credentials or discovery behavior. Local stdio
MCP uses different credential handling; the HTTP OAuth flow does not automatically
apply. A session identifier is not an authentication token.

## Verify before claiming support

Test with a real target MCP client and authorization server: discovery and consent,
invalid/expired/wrong-audience tokens, scope denial, unauthorized listings/reads,
URI validation, changed permissions and caller-isolated output. Test direct HTTP
access separately; MCP success does not prove HTTP credential forwarding works.
No such provider/client integration has been run by this project yet. See the
[host acceptance checklist](../test/NEXTJS.md#host-authentication-acceptance-checklist).

## Official references

This guide uses MCP 2026-07-28. Confirm the SDK and client implement the chosen
protocol version before claiming compatibility.

- [Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [Authorization server discovery](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/authorization-server-discovery)
- [Authorization security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations)
- [Resources](https://modelcontextprotocol.io/specification/2026-07-28/server/resources)
