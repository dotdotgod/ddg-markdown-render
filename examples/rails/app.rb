# frozen_string_literal: true
require 'bundler/setup'
require 'rails'
require 'action_controller/railtie'
require 'dotdotgod/markdown_render'
require 'json'
require 'logger'

# Host counters contain request-local state only, never cached users/grants.
module Example
  STATE = 'example.rails.state'
  class Headers
    def initialize(app) = @app = app
    def call(env)
      env[STATE] = { loads: 0, html: 0, layout: 0, checks: 0, gates: 0 }
      status, headers, body = @app.call(env)
      if env[Dotdotgod::MarkdownRender::POLICY]
        env[STATE].each { |key, value| headers["x-#{key}"] = value.to_s }
        headers['x-content-type-options'] = 'nosniff'
        headers['vary'] = 'Origin, origin' unless headers['vary'] == '*'
        headers['cache-control'] = 'public, max-age=999'
        headers['cdn-cache-control'] = 'public, max-age=999'
      end
      [status, headers, body]
    end
  end
  class Stream
    def initialize(fail: false) = @fail = fail
    def each
      yield 'one'
      sleep 0.25
      raise 'SECRET stream' if @fail
      yield 'two'
    rescue RuntimeError
      # Host-owned producer policy: stop a failed committed stream without serializing secrets
      # or asking Puma's development fallback to append a new error response.
      nil
    end
    def close; end
  end
end

class ExampleApplication < Rails::Application
  config.root = __dir__
  config.load_defaults 8.1
  config.eager_load = ENV['RAILS_ENV'] == 'production'
  config.secret_key_base = 'local-read-flow-demo-not-production-credentials-' * 3
  config.hosts = ['127.0.0.1', 'localhost']
  config.logger = Logger.new(File.join(__dir__, 'log', 'example.log'))
  config.consider_all_requests_local = false
  config.action_dispatch.show_exceptions = :all
  config.public_file_server.enabled = true
  config.middleware.insert_before ActionDispatch::ShowExceptions, Example::Headers
  # Host-owned exception application; no development stack/secret output.
  config.exceptions_app = lambda do |env|
    error = env['action_dispatch.exception']
    status = error.is_a?(ActionController::InvalidAuthenticityToken) ? 422 : error.is_a?(ActionController::UnknownFormat) || error.is_a?(ActionDispatch::Http::MimeNegotiation::InvalidType) ? 406 : error.is_a?(ActionController::RoutingError) ? 404 : 500
    [status, { 'content-type' => 'text/plain; charset=utf-8', 'vary' => 'Origin', 'set-cookie' => ['error=1; HttpOnly', 'error-two=2; Expires=Wed, 01 Jan 2031 00:00:00 GMT; HttpOnly'] }, ['Internal Server Error']]
  end
end

class DocumentsController < ActionController::Base
  markdown_documents :show, :account, :host_account, :missing, :error, :host_error, :stream, :stream_error, :direct_accepts, :fresh, :file, vary: ['Cookie', 'X-Example']
  markdown_documents :html_only, has_markdown: false, vary: ['Cookie', 'X-Example']
  markdown_documents :wildcard, vary: ['*']
  before_action :host_policy, except: [:health, :native]
  layout 'existing'
  helper_method :state
  protect_from_forgery with: :exception
  rescue_from KeyError, with: -> { render plain: 'Host missing', status: 404 }
  rescue_from ArgumentError, with: -> { render plain: 'Host chosen', status: 418 }

  def health = render(plain: 'ok')
  def native = render(plain: "Native #{request.format}")
  def show
    return render plain: 'Host POST', status: 202 unless request.env[Dotdotgod::MarkdownRender::POLICY]
    document
  end
  def account = document(gate: true)
  def host_account = document
  def html_only = document(html_only: true)
  def wildcard = document
  def missing = raise(KeyError, 'missing')
  def error = raise('SECRET controller')
  def host_error = raise(ArgumentError, 'chosen')
  def direct_accepts = document
  def fresh
    fresh_when etag: 'host-owned-validator'
    response.headers['X-Host-Validator'] = response.etag
    document unless performed?
  end
  def file
    send_file File.join(Rails.root, 'public', 'fixture.txt'), type: 'text/plain; charset=utf-8', disposition: 'inline'
  end
  def stream
    response.headers['Content-Type'] = 'text/html; charset=utf-8'
    self.response_body = Example::Stream.new
  end
  def stream_error
    response.headers['Content-Type'] = 'text/plain; charset=utf-8'
    self.response_body = Example::Stream.new(fail: true)
  end

  private
  def state = request.env[Example::STATE]
  def host_policy
    state[:checks] += 1
    response.headers['Vary'] = action_name == 'wildcard' ? '*' : 'Cookie'
    response.headers['X-Before-Format'] = JSON.generate({ present: request.parameters.key?('format'), value: request.parameters['format'], id: params[:id] })
    response.headers['X-Native-Format'] = request.format.to_s
    cookies[:example] = { value: '1', httponly: true }
    cookies[:second] = { value: '2', httponly: true, expires: Time.utc(2031, 1, 1) }
    raise 'SECRET before_action' if params[:before_throw]
    raise KeyError if params[:before_missing]
    request.accepts if action_name == 'direct_accepts' # explicit unsupported host integration probe
    # Demo identity, client controlled: never production authentication.
    @user = request.headers['X-Example-User']
    if %w[account host_account direct_accepts].include?(action_name) && !%w[alice bob].include?(@user)
      response.headers['WWW-Authenticate'] = 'Example realm="local-demo"'
      return render plain: 'Host denied', status: 401
    end
    return render plain: 'Resource denied', status: 403 if request.headers['X-Example-Resource'] == 'deny'
    return redirect_to('/existing-login', status: 302) if request.headers['X-Example-Login'] == 'redirect'
  end
  def document(gate: false, html_only: false)
    authorize = gate ? -> do
      state[:gates] += 1
      raise 'SECRET gate' if params[:gate_throw]
      render plain: 'Extra denied', status: 403 if params[:gate_deny]
    end : nil
    render_document(
      authorize: authorize,
      load: -> do
        state[:loads] += 1
        raise 'SECRET loader' if params[:load_throw]
        raise KeyError if params[:id] == 'missing'
        { title: "#{@user || 'public'} document #{params[:id]}", query: params[:q].to_s }
      end,
      html: ->(data) { @data = data; render :show },
      markdown: html_only ? nil : ->(data) { raise 'SECRET render' if params[:render_throw]; '# ' + Dotdotgod::MarkdownRender::Negotiation.escape_markdown_text(data[:title]) + "\nQuery: " + Dotdotgod::MarkdownRender::Negotiation.escape_markdown_text(data[:query]) }
    )
  end
end

ExampleApplication.initialize!
ExampleApplication.routes.draw do
  get '/api/health', to: 'documents#health'
  get '/api/echo', to: 'documents#native'
  get '/unregistered', to: 'documents#native'
  match '/', to: 'documents#show', via: [:get, :post]
  get '/posts/:id(.:format)', to: 'documents#show'
  %w[account host_account html_only wildcard missing error host_error stream stream_error direct_accepts fresh file].each do |action|
    get '/' + action.tr('_', '-'), to: 'documents#' + action
  end
end
