# Rails explicit Markdown views

Unpublished Apache-2.0 local gem. Tested only on Ruby3.4.12, Rails components8.1.4,
Rack3.2.7 and Puma8.0.2; required Ruby range is >=3.4.12, <3.5. No Rails metagem, database, server or Markdown engine is
bundled. Public gem ownership/release is deferred; install a local built .gem.

## Host setup

Require `dotdotgod/markdown_render` before initializing your Rails application.
Its Railtie installs two supported Rack middleware phases without changing host
sessions/CSRF/security policies. Explicitly opt in controller actions:

```ruby
class DocumentsController < ActionController::Base
  markdown_documents :show, vary: ['Cookie']
  before_action :existing_authentication_and_resource_policy

  def show
    render_document(
      authorize: -> { head :forbidden unless additional_resource_policy },
      load: -> { load_authorized_document(current_user, params[:id]) },
      html: ->(data) { @document = data; render :show },
      markdown: ->(data) { '# ' + Dotdotgod::MarkdownRender::Negotiation.escape_markdown_text(data.safe_title) }
    )
  end
end
```

Host functions above are application code. Call the helper inside the action AFTER
host callbacks/resource policy. The optional extra gate runs for BOTH views and uses
normal render/redirect/head to deny; any performed response prevents loading.
Loader runs once, then only the selected HTML or explicit Markdown callback runs.
A loader may itself perform a native denial. Exceptions follow host rescue_from or
exception application; redact unexpected exceptions in development as well.
The library never installs credentials, rescues all errors into a universal500 or
reverses host denial. Permission checks after rendering cannot undo prior loading.

Register HTML-only with `markdown_documents :legacy, has_markdown: false` and a null
Markdown callback. Registration/renderer availability must agree. Vary declarations
are validated ASCII names, deeply copied/frozen; no request header is trusted as policy.

## Rails Accept integration boundary

Action-scoped public controller middleware runs before native instrumentation reads
request.format. It snapshots raw HTTP_ACCEPT, sets public request.formats to HTML,
and immediately restores original merged format parameter presence/value/object.
No internal cache keys, monkeypatch, raw header rewrite or global MIME registration.
The helper negotiates ONLY the raw snapshot: missing/empty/SP-HTAB-only input,
wildcard and ties prefer HTML, including HTML-only routes. Repeated fields combine;
empty members beside valid ranges are ignored. Comma-only/malformed400 and
unavailable406 remain. Suffix/query format never selects a representation.
Original route/query params remain available. Non-GET/HEAD and unregistered actions
retain native behavior, including CSRF failures and native media negotiation.

**Host restriction:** middleware/callbacks directly reading request.accepts or
Mime::Type.parse can still throw a native406 before credential denial. Upstream route
constraints, malformed parameter parsing and unknown routes precede this integration.
Do not claim compatibility with arbitrary Accept-parsing host callbacks. Use the
host's supported authentication path without independently parsing Accept first.

## Native response and validators

Outer final headers wrap native error middleware; an inner phase runs before
Rack::ETag/ConditionalGet on response unwind. It removes ETag/Last-Modified and hides
array coercion without reading/buffering bodies, so ordinary conditional requests
receive the full selected200 rather than a cached opposite representation304.
Explicit host fresh_when/stale? that already returned304 BEFORE the helper remains
304: unsupported short-circuit, not silently relabeled200.

Final Vary retains observed host fields, Accept and declared tokens, deduplicates and
respects `*`. Three no-store headers are enforced; status/challenge/cookies/native
redirects are retained. HEAD uses native Rack::Head: no iteration, closes resource
bodies. The small body wrapper forwards each/close and genuine to_path ONLY when
present, preserving native Rack::Sendfile; it never calls to_ary or collects HTML.
Normal streams retain incremental delivery. Producers own failure/disconnect cleanup;
postcommit exceptions cannot become fresh500. The host example stops failed stream
producers without exposing errors; arbitrary streaming exceptions/Live/SSE/Turbo,
HTTP2, CDN/browser/production credentials are not certified.

`Negotiation.negotiate` and `escape_markdown_text` are independently callable.
Escaping covers inline text only, not URLs/code/tables/untrusted template sources.
See repository Rails architecture/verification and example for exact local evidence.
