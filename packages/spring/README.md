# Spring MVC explicit Markdown views

Unpublished Apache-2.0 library, Java21 / Spring MVC7.0.10 / Servlet6.1. Verified
host baseline: Boot4.1.2, Security7.1.2, Tomcat11.0.27. Use the local JAR only;
public Maven namespace, SCM/signing and Central publication are not verified.
Runtime dependency is spring-webmvc; Servlet API is provided by the host. No
Boot starter, security provider, server or template engine is bundled.

## Host composition

Register `DocumentFilter` before the Spring Security chain for REQUEST, ERROR and
FORWARD. Define explicit pure public-path matchers and trusted Vary dependencies:

```java
new DocumentFilter(List.of(new DocumentRegistration(
    request -> request.getRequestURI().equals("/account"), true, List.of("Cookie"))));
```

Do not load data or authenticate in registration. Preserve the original metadata
across error/forward dispatch; never register APIs/assets/non-read endpoints.
The host owns filter registration and ordering, credentials, resource permissions,
exception handling, response cookies/challenges and existing HTML views.

Return a deferred View from an authorized controller, without loading first:

```java
@PreAuthorize("hasRole('READER')")
@GetMapping("/account")
public ModelAndView account(HttpServletRequest request) {
    return new ModelAndView(new MarkdownView<Account>(
        authorizedService::load, existingHtmlView,
        data -> "# " + Negotiation.escapeMarkdownText(data.safeTitle()),
        additionalPolicy, "document"));
}
```

Loader receives the native request and may throw. The injected service must be
Spring's authorization proxy, not a self-invocation. Renderer returns an explicit
string. Authorize returns null to permit or a native denial View to stop both
representations before loading; it is an additional restriction, never an override.
Null Markdown renderer plus `hasMarkdown=false` registers HTML-only. HTML receives
normal model entries plus the loaded data under the declared model key.

## Security and lifecycle

Native route/controller authentication/resource checks must run BEFORE negotiation.
A service-only policy is too late to give 401/403 precedence over malformed Accept;
retain loader-boundary policy as defense in depth. Controller @PostAuthorize and
postHandle may reject the deferred ModelAndView with load0; an interceptor is NOT
an authentication layer. @PostAuthorize on a loader runs after fetching and cannot
promise load0. Existing `returnObject.owner` expressions for domain-returning
controllers must be migrated deliberately: the controller now returns ModelAndView.

Unexpected exceptions follow the host's generic/redacted error policy, including
in development; intentional host status/body/challenges remain host-owned. The
library does not replace errors with a universal 500. After commitment a stream
cannot be rewound: let the native container abort or follow host stream policy.

## HTTP boundary

- Same URL, GET/HEAD, mandatory strict raw Accept; missing/empty/SP-HTAB-only input,
  wildcard and ties prefer HTML, including HTML-only routes. Repeated fields combine;
  empty members beside valid ranges are ignored. Comma-only/malformed returns400,
  unavailable406. Host authorization still precedes selection.
- Negotiation.negotiate and escapeMarkdownText are pure helpers. Inline escaping
  is not URL/code/table/template-source encoding.
- DocumentFilter snapshots configuration; final Vary merges host fields, Accept
  and declarations, deduplicates and respects wildcard. Request Vary is not trusted.
- Three cache headers become private,no-store / no-store. Wrapper finalizes before
  writes, flush/close, flushBuffer/sendError/sendRedirect and handles reset/resetBuffer.
  Native HTML/stream bodies are never collected or converted. Cookies/status stay.
- Tomcat canonicalizes text types to `text/html;charset=utf-8` (no space), equivalent
  to the declared UTF-8 representation; GET/HEAD metadata matches, wire HEAD is empty.
- Request-scoped grants/counters only; no shared identity. Servlet synchronous
  callbacks must cooperate with interruption and producer cancellation. Arbitrary
  blocking IO, async/nonblocking callback races, SSE/upgrade/HTTP2 are not certified.
- This example's stateless Basic/request-cache settings are HOST demo policy only;
  the library never changes sessions/CSRF. Stateful hosts must verify native GET/HEAD
  session-cookie side effects rather than stripping cookies to force parity.

See repository Spring architecture/verification and the native example. No public
release, credential-provider certification, JSP engine, CDN or hosting is claimed.
