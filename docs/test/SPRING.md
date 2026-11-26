# Spring MVC verification

Status: local native MVC policy and independent Maven regressions verified on2026-10-28UTC.
JDK21.0.13, Maven3.9.16, Boot4.1.2, Framework7.0.10, Security7.1.2,
Tomcat11.0.27, Servlet6.1. No public registry, remote Git or deployment work.

## Reproduction

Use the approved temporary SDK PATH/JAVA_HOME and private HOME/TMPDIR/Maven
repository; do not change global Java/Maven or the user's port3000 server.

```bash
# packages/spring:
mvn test verify
mvn dependency:tree
mvn source:jar javadoc:jar
mvn org.apache.maven.plugins:maven-install-plugin:3.1.4:install-file \
  -Dfile=target/markdown-render-spring-0.1.0-alpha.0.jar -DpomFile=pom.xml
# examples/spring:
mvn verify
mvn dependency:tree
# root, Node22.23.4 and approved Java/Maven on PATH:
node --test tests/spring.audit.test.mjs tests/spring.integration.test.mjs tests/spring.package.smoke.test.mjs
```

## Local policy regression (2026-10-28 UTC)

Current local [policy](../spec/HTTP_CONTRACT.md) defaults missing/empty/SP-HTAB-only
Accept to HTML, including HTML-only routes. Comma-only/malformed400, q=0/406 and
host-first authorization remain. The38-case suite and server/artifact/audit regressions
pass. The separately labeled package hashes predate the policy change.

| Check | Result |
| --- | --- |
| Library JUnit tests | 47/47, all38 shared fixtures plus blank/invalid assertions, exit0 |
| Host real WebApplicationContext MockMvc/security | 3/3, exit0 |
| Runtime/source/Javadoc packaging | pass; Javadoc warnings fail the build |
| Compiled-class and Boot-JAR real HTTP | all38 raw fixtures per mode,7 scenario groups each |
| Independent fresh Maven consumer | actual JAR restore/compile/MockMvc/Boot package/full HTTP pass |
| Combined Node wire/package/audit tests | 144/144 nodes, exit0; no skipped assertions |
| Library required runtime OSV | 11 exact coordinates, zero findings |
| Library test/provided OSV | 24 exact coordinates, zero findings |
| Host/test OSV | 81 exact coordinates, zero findings |
| Independent host required runtime OSV | 43 exact coordinates, zero findings |

Counts include named parent/subtest nodes. All OSV query failures, unexpected schema,
per-result errors, incomplete pagination or advisories fail the enabled assertion.
The audit self-check proves malformed/error responses cannot masquerade as clean.
Audit does not scan reachability, build plugins, JDK, OS or production configuration.

## Coverage

- Same public URL with native existing HTML View/layout or explicit Markdown;
  loader1/HTML0/layout0 on Markdown, strict missing/empty/repeated Accept, q/charset,
  specificity/zero exclusion and the current 38-case suite through raw native HTTP.
- ASCII token/OWS boundary, Unicode folding rejection and quoted literal/escaped
  NUL/C0/DEL both before/after q reject400. Legal SP/HTAB/visible/obs-text quoting stays valid.
- Native Basic401 and controller/resource403 precede malformed negotiation and load0;
  host-only versus additional deny/throw, controller PostAuthorize and postHandle
  rejection load0. Concurrent alice/bob request-scoped principals do not leak output.
- Host404/418/custom body/challenge and generic500 survive real ERROR dispatch;
  authorize/load/HTML/Markdown errors never expose SECRET. Original document policy
  persists across FORWARD and reset/resetBuffer, including early wildcard.
- GET/HEAD200/400/401/403/404/406/500/418/302 status/representation/cookies/challenge/
  location/cache/counters parity with0 HEAD bytes. Tomcat canonical type spacing is
  normalized for semantic comparison; no charset/type expectation is weakened.
- Exact final Vary token sets, duplicate removal, attacker request-Vary ignored,
  three no-store fields. Cookie values include Expires commas, not merely counts.
  Multibyte query text survives both views; known Content-Length equals UTF-8 bytes.
- All four redirect overloads verify finalization BEFORE immediate native commit,
  original status/Location/clearBuffer; writer checkError/close/repeated identity retained.
- Real incremental stream first chunk arrives before delayed second chunk (>=200ms);
  committed failure must first expose200/final headers/partial body then abort,
  never a replacement500. No body collection. Native reset removes stale buffered data.
- Interruption before load and after renderer prevents output; producer blocking IO
  and client-disconnect interruption require host cooperation, not forced cancellation.
- Unregistered/API/assets and non-read paths retain native behavior. Spring may itself
  return406 for an unregistered ResponseBody request with broken Accept; the test
  verifies no document headers and ordinary successful application/json separately.

## Artifact and isolation evidence

Exact runtime-class/resource and source-file allowlists reject extra configuration,
BOOT-INF classes or hidden files. Javadoc files have a checked allowlist, project
Apache license plus retained JDK/jQuery legal notices. Runtime/source JARs include
LICENSE/README/POM; POM declares actual Spring runtime and provided Servlet only,
with test dependencies scoped test. No fake SCM/signing/developer ownership fields.

Fresh independent Maven repository restores a versioned file-feed JAR/POM, verifies
its SHA256, checks classpath points at that downloaded JAR rather than a reactor or
source classes, compiles/tests/packages a native Boot app, then runs the full wire
matrix. Local artifact restore is not Central publication or anonymous remote restore.
Pre-policy inspected SHA256 (ZIP metadata may change on each pack):

- Runtime: b180c54d236f85ad08df47b97e91c19733cd7170ae57ed256b3746a9921eb0e0
- Sources: 354013f44559a3970247a018f597ab62ab041f79c51444a666c5d7dfef518ee2
- Javadoc: f7e405cd15cc3b87b4fb065027ac52627a1fae22157a08a26df1fe5c8f306214

Tests copy source into unique temporary apps, isolate Maven repositories/homes,
forward only approved tool paths, use random loopback ports and own process groups.
Cleanup terminates owned build/Java processes before deleting directories. Existing
Next127.0.0.1:3000/PID19750 was preserved. No framework patches/custom server/proxy.
TLS/CDN, browsers, stateful auth providers, WebFlux/JSP, async/SSE/upgrade/HTTP2 remain
unverified. Next HTML Vary and Nuxt/Cloudflare audits stay enabled; Astro's former
empty-header400 mismatch is historical under the new local HTML default.
