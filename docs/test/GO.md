# Go verification

Status: local Go policy and independent artifact regressions verified on2026-10-28UTC.
Go **1.27.3**, standard net/http, no third-party module/runtime dependencies.
No public module publication, Git tag/push, remote restore or app deployment.

## Commands

Use the approved Go 1.27.3 toolchain, not a global upgrade. Set temporary GOPATH,
GOMODCACHE and GOCACHE; set GOWORK=off so another workspace cannot mask dependencies.
The commands below run from their indicated directories.

```bash
# packages/go and examples/go, separately:
go test ./...
go test -race ./...
go vet ./...
go mod tidy
go list -m all
govulncheck ./...
# root, Go 1.27.3 on PATH or DDG_GO set to its executable:
node --test tests/go.integration.test.mjs
node --test tests/go.package.smoke.test.mjs
```

## Local policy regression (2026-10-28 UTC)

Current local [policy](../spec/HTTP_CONTRACT.md) defaults missing/empty/SP-HTAB-only
Accept to HTML, including HTML-only routes. Comma-only/malformed400, q=0/406 and
host-first authorization remain. The shared38-case suite, race/vet and independent
artifact regression pass. The separately labeled archive hash predates this change.

| Check | Result |
| --- | --- |
| Library unit/native wire regressions | 81 test nodes pass, 38 common fixtures included |
| Example raw TCP tests | 45 test nodes pass, 38 common fixtures included |
| Both modules race detector and vet | pass, exit 0 |
| Actual go-run/built servers + independent artifact | 87 combined Node test nodes pass, exit0; each server mode has38 raw fixtures |
| Independent file-module proxy consumer | download/verify/build/real HTML+Markdown HTTP pass, exit 0 |
| govulncheck1.9.0 snapshot (2026-10-25) | both graphs finding-free then; not a fresh policy-task scan |
| Dependency graph | standard library only; example requires local adapter |

No skips or expectation relaxation. These counts include named parent/subtests.
The Go finding-free snapshot is not a workspace security pass. See the
[current JS security gates](README.md); Next HTML Vary remains unresolved.
Astro's former empty-header400 mismatch is historical under the new local policy.

## Coverage

- Same URL HTML/Markdown, missing/empty/OWS/repeated Accept and the current 38 cases,
  strict syntax and HTML-only 406. GET/HEAD 200/400/401/403/404/406/500 and zero wire body.
- Host-only and additional authorization before negotiation/loading for both views,
  nil access accepted; explicit Response wins even with error and Body.Close runs.
  Host challenge, custom denial body, multiple Set-Cookie including Expires commas.
- Markdown load 1/HTML render 0, denied load/render 0, URL/path/query escaping, typed
  request-context grant and 24 concurrent alternating identities under race detector.
- Final Vary/declarations/wildcard/dedup, ignored request Vary, all three no-store
  headers; direct-map lower/mixed-case duplicates cannot retain permissive policy.
- Implicit writes, explicit 401 then body, nil/empty Content-Type, encoded body,
  empty first write, io.Copy streams retain native net/http sniffing/framing/HEAD.
- ResponseController flush-before-body/commit, actual versus unsupported Flusher,
  Unwrap/deadline traversal, 103 then final/repeated status, empty default 200.
- Generic errors clear stale entity metadata and case variants; panic before commit
  becomes 500, panic after write/flush and ErrAbortHandler propagate rather than rewrite.
  Copy failures abort and close bodies; real request cancellation reaches loader.
- Unregistered/API/assets and non-read handling stay outside negotiation.

Arbitrary blocking body readers require producer cancellation. No browser, TLS,
HTTP2 push, upgrade/hijack, SSE or CDN/deployed-origin certification was performed.
See the [writer support boundary](../arch/GO.md).

## Artifact and process evidence

The independent consumer receives a deterministic zip containing seven source files:
LICENSE, README.md, go.mod, escape.go, handler.go, negotiate.go and response.go.
It checks the Apache license, proper module@v0.1.0-alpha.0 prefixes, no Replace,
separate module cache, download h1 checksum and go mod verify. The copied example
then compiles/runs against the downloaded artifact, not source links/workspace.

Pre-policy inspected local archive SHA256:
`e72c0da99789a62009971b89adc70bf5b86ac5c244499c3b43d28545f10d0764`.
Local module checksum: `h1:NFq0hwAvAOOLTJd/XeUsRuTX5KXUQf2x9JpKyueX810=`.
GOSUMDB=off is confined to this file-proxy smoke; public sumdb/VCS/proxy verification
remains pending actual repository identity and release authorization.

Actual go run and built release tests use random loopback addresses. Child process
groups and bounded termination are reused from the tested Node process helper.
Only sanitized environment/toolchain cache paths are passed. Cleanup stops owned
servers first, runs native go clean -modcache for the read-only private module
cache, then removes the temporary root. User port3000/PID19750 is preserved.
