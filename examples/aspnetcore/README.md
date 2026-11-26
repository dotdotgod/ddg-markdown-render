# ASP.NET Core MVC and Razor Pages example

Local-only .NET 10 host, Apache-2.0. SDK **10.0.402**, shared ASP.NET Core/runtime
**10.0.13**, net10.0. Use the pinned SDK from a temporary/project-local installation;
do not change system SDKs or run workload updates. The project is nonpackable.

```bash
cd examples/aspnetcore
dotnet restore
dotnet run --urls http://127.0.0.1:0
dotnet build -c Release
dotnet list package --vulnerable --include-transitive
```

Keep CLI home/NuGet caches temporary. The server prints its runtime and random
loopback URL; request the same URL with text/html or text/markdown. Existing native
MVC ViewResult and Razor PageResult layouts render only for HTML. No scraping or
Markdown template engine is used. Markdown load is once, Razor/layout render zero.
Current local missing/empty/SP-HTAB-only Accept selects HTML after host authorization,
including HTML-only routes; comma-only/malformed400 and q=0/406 are unchanged.
See the [contract](../../docs/spec/HTTP_CONTRACT.md).

| Paths | Meaning |
| --- | --- |
| `/mvc`, `/pages` | Public shared-data document |
| `/mvc/posts/hello-world`, `/pages/hello-world` | Native route/query values |
| `/mvc/account`, `/pages/account` | Native auth/resource policy plus extra gate |
| `/mvc/host-account`, `/pages/host-account` | Host-only protection |
| `/mvc/html-only`, `/pages/html-only` | Registered HTML-only negotiation |
| `/mvc/posts/missing`, `/pages/missing` | Host-owned 404 error re-execution |
| `/mvc/wildcard` | Trusted Vary wildcard |
| `/unregistered`, `/api/echo`, `/robots.txt` | Host pass-through |

`X-Example-User: alice|bob` is client controlled, only a flow test, NOT credential
verification. Native authentication challenges anonymous callers; native resource
filters allow account content only for alice. Never expose real private data with
this scheme. Production sessions/OAuth/MCP are not implemented or certified.

The host retains exception and denial ownership. Queries resource-deny, before-deny,
after-deny, result-deny and gate-deny demonstrate short circuits with no loading.
`?number=not-a-number` exercises native model binding; deferred results explicitly
validate ModelState. `?gate-throw`, `?load-throw`, `?render-throw`, `?throw` produce
redacted host 500; `?host-throw` preserves a host-selected 418 and cookies.
`?redirect` preserves a host login redirect; `?stream` demonstrates a committed
partial stream abort rather than a replacement 500. `?slow` accepts cancellation.

Register response policy before error handling/routing, capture documents after
routing before auth, and keep protected loading deferred until result execution.
Native action/page AFTER-handler filters can still deny before loading; resource
AFTER-result callbacks cannot rewind already-loaded data. Host exception handlers
must redact unexpected messages in all environments.

Repository tests run isolated Debug/Release copies and an independent nupkg consumer:
`node --test tests/aspnetcore.integration.test.mjs tests/aspnetcore.package.smoke.test.mjs`.
Public NuGet publication/signing/ownership and actual deployment are deferred.
