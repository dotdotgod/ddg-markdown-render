# Spring MVC local example

Apache-2.0, Java21.0.13, Maven3.9.16, Boot4.1.2 / MVC7.0.10 / Security7.1.2 /
Tomcat11.0.27 / Servlet6.1. No application deployment or Maven publication.
The adapter is a normal dependency from an inspected local artifact, not bundled source.

## Run locally

With the approved tools on PATH and temporary Maven/HOME/cache paths:

```bash
# packages/spring:
mvn verify
mvn org.apache.maven.plugins:maven-install-plugin:3.1.4:install-file \
  -Dfile=target/markdown-render-spring-0.1.0-alpha.0.jar -DpomFile=pom.xml
# examples/spring:
mvn verify
java -jar target/spring-example-0.0.0-local.jar --server.address=127.0.0.1 --server.port=0
```

The server prints its loopback URL. Request the SAME URL using Accept text/html or
text/markdown. Basic fixture credentials are alice:demo-only (reader) and
bob:demo-only (not a reader). These are local test accounts, not a certified real
identity provider. Native Basic, controller and proxied service policy stay active.
The demo deliberately selects stateless sessions/no request cache for deterministic
GET/HEAD cookies; those settings are not library requirements or production guidance.
Host CSRF remains enabled, including native POST denial.
Current local missing/empty/SP-HTAB-only Accept selects HTML after native host checks,
including HTML-only routes; comma-only/malformed400 and q=0/406 rules remain.
See the [contract](../../docs/spec/HTTP_CONTRACT.md).

| Path | Demonstrates |
| --- | --- |
| `/`, `/posts/hello-world?q=...` | Public shared data, native View/layout, query/route propagation |
| `/account`, `/host-account` | Native host/controller/service security; extra gate only on account |
| `/html-only`, `/wildcard` | Registered availability and wildcard response dependencies |
| `/post-deny`, `/interceptor-deny` | Native post-controller and postHandle denial before load |
| `/missing`, `/posts/missing`, `/send-error` | Host404 and real ERROR dispatch |
| `/error-doc`, `/host-throw` | Redacted generic500 and host-chosen418 |
| `/forward-doc`, `/reset-doc`, `/reset-buffer-doc`, `/flush-doc` | Native dispatch/reset/commit semantics |
| `/stream-doc`, `/committed-error` | Incremental native stream; committed failure abort |
| `/api/echo`, `/unregistered`, `/robots.txt` | Ordinary host behavior, no document policy |

Query gate-deny/gate-throw on account exercises the optional restriction; render-throw
exercises native HTML/Markdown renderer failure. Native exception handling owns the
status/body and hides unexpected exception details. Both expressions load once;
Markdown executes no HTML or layout. X-Loads/X-HTML-Renders are test counters only.

Root native tests copy the host/library into unique temporary roots and run classes,
Boot JAR and independent artifact consumers with random ports and owned-process cleanup.
See the repository's Spring verification guide for full commands, counts and limits.
