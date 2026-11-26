# Rails native integration

Status: unpublished local adapter; Ruby3.4.12/Bundler4.0.23, Rails components8.1.4,
Rack3.2.7/Puma8.0.2. See [setup](../../packages/rails/README.md) and
[verification](../test/RAILS.md). No public RubyGems or application deployment.
Current local [Accept policy](../spec/HTTP_CONTRACT.md) defaults missing/empty/SP-HTAB-only
input to HTML, including HTML-only routes. Comma-only/malformed400, q=0/406 and host
checks stay unchanged; the38-case suite and combined138-node server/artifact checks pass.

## Explicit registration and host policy

```text
registered Controller.use action middleware before native instrumentation
 -> snapshot original raw Accept and public request.formats=[:html]
 -> immediately restore original merged format parameter presence/value/object
 -> existing before_action credential/resource policy
 -> action calls render_document -> optional restrictive gate
 -> strict raw Accept -> authorized load once -> native ERB OR explicit Markdown
```

The public formats setter prevents Rails instrumentation from parsing malformed
Accept before normal host authentication. It also updates merged parameters, which
are restored immediately in ensure. No internal ActionDispatch cache key is written,
no request header rewritten, no global MIME registry or security policy changed.
Query/route extensions and format arrays/maps retain native precedence but never
select Markdown: only the original snapshot participates. Non-read/unregistered
requests retain native negotiation and CSRF behavior.

Host before_action policies stay authoritative; the helper is called inside the
action after permission checks. Additional authorize uses native render/head/redirect,
and performed? stops further negotiation/loading. Both views load the same data once;
Markdown never invokes HTML/ERB/layout. Host rescue_from and exceptions_app retain
intentional denial/status/body/cookies/challenge and redact unexpected failures.
The library does not universally rescue errors or install credential/session providers.
Demo user headers are client controlled, not verified production identity.

## Important supported-host restrictions

A callback or upstream middleware directly reading request.accepts/Mime::Type.parse
can still raise native406 before host denial. This bounded counterexample is tested
and documented, not hidden as full arbitrary-host compatibility. Upstream routing,
constraints and malformed parameter parsing can precede registration. Permission
checks after rendering cannot promise denied load0. Live/Turbo/API-only products,
SSE/async streaming, browser/CDN/credential-provider certification are outside scope.

## Rack response and validators

Railtie installs an outer finalizer before native Rails exception middleware and a
registered-only phase inside Rack::ETag (response unwind before ETag/ConditionalGet).
No-store alone does not disable those validators on Rack3.2.7. The inner phase removes
ETag/Last-Modified and hides array coercion without reading/collecting response bodies,
so supported explicit rendering gets full selected200 on conditional requests.
Explicit host fresh_when/stale? before the helper can already return304; it remains
304/body0/load0 rather than being falsely relabeled200. The test replays the actual
native validator captured by the host fixture, not an invented MD5 value.

Final Vary merges previously observed host fields, Accept and deeply frozen trusted
ASCII declarations, case-insensitive dedup/wildcard preserved; incoming Vary ignored.
Three no-store headers apply to registered success/denials/errors. Native status,
redirect/cookies/challenge stay intact; HTML is never converted or buffered.

StreamBody forwards each/close only, hides to_ary and forwards genuine to_path via a
separate FileBody class only when the native body has it. This preserves Rack::Sendfile
without advertising file capability for every response. Native Head suppresses body
iteration and closes resources; unit tests cover actual file acceleration, GET/HEAD,
304 cleanup, iterator failure and idempotent close. Incremental Puma delivery stays
incremental. Producers own disconnect/error cleanup; the example catches its own
postcommit producer failure and stops without exposing secrets or replacing status.
Unmanaged Puma development error fallback is not a safe stream redaction policy.

## Package and audit

Explicit gemspec allowlist ships six Ruby/README/Apache files without git ls-files,
framework/server skeletons or test fixtures. Runtime dependencies are exact tested
Rails components and Rack; no mandatory template engine or server. Normal host ERB
is already Rails functionality. Static assets require no precompilation; no asset
pipeline support is claimed. Public SCM/homepage/ownership metadata is not fabricated.

Independent consumers install the actual .gem with normal dependency resolution into
a fresh GEM_HOME, use ordinary exact gem dependency (no path/git/RUBYLIB fallback),
and verify full_gem_path/loaded source before running production HTTP. Required Rails
and separate Puma/host graphs are audited with ruby-advisory-db and no ignores.
Ruby's default json2.9.1 can satisfy unconstrained Rails dependencies despite a known
advisory; normal bundle update json selects the patched registry version. Tests audit
after that normal update, not by suppressing findings. Audit does not certify Ruby,
OS, native libraries, reachability, deployment or earlier adapters' failed gates.
