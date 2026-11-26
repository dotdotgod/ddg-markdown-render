# Rails native local example

Private/unpublished host using Ruby3.4.12/Bundler4.0.23, Rails8.1.4 components,
Rack3.2.7 and Puma8.0.2. No database/generator/asset pipeline/extra template engine.
The Gemfile path reference is development-only, not external package verification.

```bash
# examples/rails:
bundle install
bundle exec puma -C config/puma.rb config.ru
# repository root, approved Ruby and GEM_HOME plus Node22.23.4:
node --test tests/rails.integration.test.mjs
node --test tests/rails.package.smoke.test.mjs
```

The server binds a random 127.0.0.1 port and prints its URL. Request that SAME URL
with text/html or text/markdown. HTML uses normal ERB and the existing layout;
Markdown is an explicit string from the same data. Static assets are native public
files; asset precompilation is not applicable because no asset pipeline is installed.
Current local missing/empty/SP-HTAB-only Accept selects HTML after host callbacks,
including HTML-only routes; comma-only/malformed400 and q=0/406 are unchanged.
See the [contract](../../docs/spec/HTTP_CONTRACT.md).

| Path | Behavior |
| --- | --- |
| `/`, `/posts/hello-world` | Public shared data, format/query/extension preservation |
| `/account`, `/host-account` | Native before_action and optional additional gate |
| `/html-only` | Explicit HTML-only registration, Markdown-only406 |
| `/missing`, `/host-error`, `/error` | Host rescue404/418 and redacted native exception500 |
| `/wildcard` | Trusted Vary wildcard |
| `/stream`, `/stream-error`, `/file` | Native stream/producer policy/file and HEAD |
| `/fresh`, `/direct-accepts` | Deliberately unsupported host lifecycle counterexamples |
| `/unregistered`, `/api/echo`, `/robots.txt` | Native host behavior, no document policy |

X-Example-User alice|bob is client controlled: demo flow, NOT credential verification.
Host X-Example-Resource deny returns403; X-Example-Login redirect retains native302.
Additional gate_deny/gate_throw and load_throw/render_throw test fail-closed ordering.
CSRF protection stays enabled: POST without a valid token retains host422 behavior.
No real private data, session/OAuth/MCP provider, application/CDN deployment or public
gem publication is certified. See package setup and maintained Rails test evidence.
