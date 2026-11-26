# Spring MVC native integration

Status: unpublished local implementation; JDK21.0.13, Maven3.9.16,
Boot4.1.2 / Framework7.0.10 / Security7.1.2 / Tomcat11.0.27 / Servlet6.1.
See [setup](../../packages/spring/README.md) and [verification](../test/SPRING.md).
Current local [Accept policy](../spec/HTTP_CONTRACT.md) defaults missing/empty/SP-HTAB-only
input to HTML, including HTML-only routes. Comma-only/malformed400, q=0/406 and host
permission precedence remain; refreshed38-case server/artifact/audit evidence passes144/144 nodes.

## Request and authorized data flow

```text
pure explicit DocumentRegistration
 -> outer DocumentFilter before native Spring Security (REQUEST/ERROR/FORWARD)
 -> native authentication and controller/resource method authorization
 -> controller returns ModelAndView(MarkdownView), without loading
 -> controller PostAuthorize and ordinary host postHandle
 -> optional restrictive gate -> strict raw Accept -> shared loader once
 -> existing native HTML View/layout OR explicit Markdown string
```

The library depends on spring-webmvc, not Boot starters, security providers,
servers or template engines. Servlet API is provided by the host. No automatic
route discovery, internal Markdown endpoint, scraping or cross-language runtime.
The optional gate returns a native denial View or null to permit on both views;
it never overrides a host rejection. Exceptions remain in the host error pipeline,
which must redact unexpected failures including in development.

Use the injected authorization-proxied shared service; self-invocation bypasses
Spring method security. Native route/controller permission must precede negotiation
so malformed Accept never overrides credential/resource denial. Service-only checks
are too late for that precedence. Loader PostAuthorize runs after data fetching and
cannot promise load0. Existing domain returnObject expressions cannot transparently
inspect data hidden behind a ModelAndView: the host must adapt its policy deliberately.
HandlerInterceptor is not an authentication layer. The example's postHandle denial
only proves deferred rendering respects ordinary controller-result replacement.

## Final native response

DocumentFilter snapshots immutable registration and early host Vary into request
attributes, retaining the original registration across ERROR/FORWARD dispatch.
It finalizes current/early Vary + Accept + declared names case-insensitively,
preserves wildcard and enforces all three no-store fields. Incoming Vary is ignored.
Only explicit registered GET/HEAD are affected. No host session/CSRF/cache policy
is reconfigured globally; unregistered/API/asset/non-read behavior stays native.

A public HttpServletResponseWrapper streams directly. Writer/output-stream write,
flush/close, flushBuffer, both sendError and all four Servlet6.1 sendRedirect
overloads finalize before native commitment. reset clears writer selection;
resetBuffer preserves native selection. PrintWriter checkError retains the native
writer error state. No ContentCachingResponseWrapper, body collection or framework
patch is used. ERROR handlers may reset and replace ordinary host error responses;
registered policy is reapplied before their writes. After commitment no invented
500 can replace a partial stream; the native container aborts on a failed writer.

Tomcat canonicalizes Content-Type whitespace to text/html;charset=utf-8, preserving
the required UTF-8 semantics. Explicit Markdown strings declare UTF-8 byte length;
native HTML/denials/streams preserve the host framing. HEAD executes the same policy,
selection and loading but sends no wire bytes. Stateful session/request-cache
cookies may have native GET/HEAD side effects: hosts must test them, not discard
cookies to force equality. The example deliberately chooses stateless Basic only.

Thread interruption is checked before/after load and after Markdown rendering.
Callbacks/producers must honor interruption and IO cancellation; arbitrary blocking
reads, client disconnect interruption, async/nonblocking races, HTTP2, upgrade/SSE,
other servlet containers and JSP engines are not certified. Nonblocking stream
readiness/listener methods delegate, not an async support claim.

## Artifact and audit boundary

Normal runtime JAR, source JAR and Javadoc JAR retain Apache licensing; Javadoc's
third-party JDK/jQuery legal notices remain. Public SCM/developer/signing metadata
is omitted rather than invented. The external consumer has a fresh Maven repository,
restores the inspected versioned JAR/POM from a file feed, compiles/MockMvc-tests,
packages a Boot host and reruns real HTTP. No reactor/systemPath/source-link fallback.

OSV queries cover actual exact library runtime, library test/provided, host/test
and independent runtime graphs separately. Errors/malformed responses fail closed;
zero findings do not certify reachability, build plugins, JDK/OS or deployment.
Central namespace/signing/anonymous restore and all publication remain deferred.
