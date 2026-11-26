# Rails verification

Status: local policy and independent .gem consumer regressions verified on2026-10-28UTC. Ruby3.4.12,
Bundler4.0.23, Rails8.1.4 components, Rack3.2.7/Puma8.0.2. No RubyGems publication,
remote Git operations or deployment. System Ruby2.6.10 is unchanged.

## Commands

Use temporary Ruby/GEM_HOME/GEM_PATH/Bundler state, not a global SDK upgrade.

```bash
# packages/rails:
bundle install
bundle exec rake test
gem build dotdotgod-markdown-render-rails.gemspec
bundle-audit check --update --format json
# examples/rails:
bundle install
bundle-audit check --update --format json
# root, approved Ruby environment + Node22.23.4:
node --test tests/rails.integration.test.mjs tests/rails.package.smoke.test.mjs
```

## Local policy regression (2026-10-28 UTC)

Current local [policy](../spec/HTTP_CONTRACT.md) defaults absent/empty/SP-HTAB-only
Accept to HTML, including HTML-only routes. Comma-only/malformed400, q=0/406 and
host-before-selection authorization remain. The38-case suite and installed-gem
regression pass. The separately labeled gem hash predates the policy change.

| Check | Result |
| --- | --- |
| Minitest native parser/Rack/public format tests | 46 runs/161 assertions, exit0; all38 fixtures |
| Actual Puma development and production | each46 nodes, all38 raw fixtures, exit0 |
| Fresh installed-gem production HTTP | same46 nodes/full matrix, exit0 |
| Combined actual servers/package command | 138/138 nodes, exit0 |
| Required Rails component and host audits | zero advisory results, exit0; no ignores |
| gem build/spec/files/installed source inspection | six-file exact allowlist, Apache license, exit0 |

Counts include named parent/subtests; no skips/fixture relaxation. Runtime Minitest
spec version is5.27.0 (upstream constant still says5.26.2). Rake13.4.2 is test tooling.
Gem build warns that no homepage exists: no fake public repository URL was inserted.
Asset precompilation is not applicable to this minimal static-public-file application;
no asset engine was installed merely to check a box.

## Coverage and native boundaries

- Current 38 raw Accept cases in both modes and installed consumer; missing/empty/OWS,
  repeated fields, q/specificity/charset, whole-header400 and HTML-only406.
- ASCII tokens/OWS/absolute anchors, literal/escaped quoted C0/DEL rejection,
  legal quoted extensions and inline multibyte escaping. Trusted Vary strings are
  deeply duplicated/frozen; caller string/array mutation cannot alter policy.
- Public formats setter restores merged format key presence/value/object; nil/false/
  string/array/map unit probes and native query/route format precedence pass. Original
  Accept stays unchanged; no MIME global/cache-write patch or URL/User-Agent selection.
- Native before_action credential/resource denial and extra gate before both views:
  malformed anonymous401/resource403 with load0, same challenge/cookies/security/final
  policy. load1/ERB0/layout0 on Markdown and native existing layout on HTML.
- Before-action rescue404/generic500, host rescue404/418, native exception500 and302 retain
  native status/body/cookies/Location. Errors from gate/loader/renderer expose no SECRET.
  CSRF remains enabled; tokenless POST retains native422 and no document policy.
- GET/HEAD200/400/401/403/404/406/418/500/302 metadata/cookie/challenge/count parity,
  zero HEAD bytes. Literal TCP probes verify bytes after header terminator for HTML,
  Markdown,400/auth denial/error/file rather than trusting node:http HEAD suppression.
- Exact final Vary tokens include early Cookie/Origin/Accept/X-Example, wildcard wins,
  request Vary ignored, three no-store fields and no residual validators.
- Conditional registered render returns full selected200. Unsupported host fresh_when
  replay uses its ACTUAL fixture-captured validator and requires304/body0/load0;
  no permissive200-or304/guessed-hash assertion. Native304 closes unread tracked body.
- Dual to_ary/to_path real file body goes through ordinary Rack::Sendfile x-sendfile
  in unit tests, retains genuine path, never eagerly iterates/coerces, closes once
  under GET/HEAD. Ordinary file HTTP has unchanged multibyte bytes and HEAD0.
- Body wrapper identity/capability, unread Head close, iteration-error resource close,
  native exception response/body preservation and unregistered response identity.
- Real incremental chunks arrive >=200ms apart. The host-owned failing producer
  stops after partial200 without SECRET/new500. Arbitrary server fallback after an
  unhandled committed producer exception is not certified; cleanup belongs to host.
- Sixteen concurrent alternating alice/bob request-local results do not mix grants.
  Unregistered/API/static assets/non-read paths preserve native behavior.
- Direct request.accepts malformed parsing is a NAMED unsupported host counterexample:
  native406 before credential policy can finish, load0/no challenge. Upstream routing/
  parameter failures also precede the opt-in boundary; see [architecture](../arch/RAILS.md).

## Artifact and security evidence

The actual .gem contains LICENSE/README and four public Ruby files; explicit gemspec
files do not depend on Git. Package metadata declares Apache-2.0 and allowed_push_host
rubygems.org, but no push was run. Required components are railties/actionpack/
activesupport8.1.4 and Rack3.2.7; no Rails metagem/server/database engine is bundled.

A fresh GEM_HOME installs inspected .gem with native dependency resolution; exact
ordinary Gemfile dependency has no path/git/source-link override. Installed full_gem_path
and loaded Ruby source are checked before native production boot/full wire tests.
Runtime graph audit runs BEFORE Puma/test tool installation; host audit is separate.
An initial native default-json2.9.1 resolution raised CVE-2026-54696; normal bundle
update json resolves the patched version, followed by clean enabled audit. No override,
ignore, skipped assertion or claim that bundled/default gems are automatically safe.
Ruby advisory DB commit03da937a9e171e3fedebde6620e203559b7a60c0,1269 advisories.
Pre-policy inspected local gem SHA256:
`ee4e8e4b12c765cf3a4a439f56ae90d6dfd220691f16b0a70d47656eb96b3b58`.
Artifact hashes may change with docs/build metadata; each run inspects its own artifact.
Public owner/name reservation/anonymous restore remains deferred. Audit excludes
Ruby/OS/native-library reachability and does not clear other adapters' HTTP/security gates.

Temporary source copies, random loopback ports, owned process-group cleanup and
sanitized environments preserve the user's127.0.0.1:3000/PID19750. Ruby/Bundler/gems/
caches stay under approved temporary paths. No framework patch/custom server/proxy,
production credential provider, browser/CDN/Turbo/Live/SSE/sendfile deployment claims.
