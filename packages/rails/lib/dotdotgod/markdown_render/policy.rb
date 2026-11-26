# frozen_string_literal: true

module Dotdotgod
  module MarkdownRender
    POLICY = 'dotdotgod.markdown_render.policy'
    ACCEPT = 'dotdotgod.markdown_render.accept'

    class Configuration
      attr_reader :has_markdown, :vary
      def initialize(has_markdown:, vary:)
        @has_markdown = has_markdown
        @vary = vary.map do |field|
          raise ArgumentError, 'Invalid Vary field name' unless field.is_a?(String) && Negotiation::TOKEN.match?(field.b)
          field.dup.freeze
        end.freeze
        freeze
      end
    end

    # Opt-in controller middleware runs before process_action instrumentation parses format.
    # The PUBLIC setter also writes merged params: restore presence/value immediately, not caches.
    class Registration
      def initialize(app, configuration)
        @app, @configuration = app, configuration
      end
      def call(env)
        return @app.call(env) unless %w[GET HEAD].include?(env['REQUEST_METHOD'])
        request = ActionDispatch::Request.new(env)
        parameters = request.parameters
        present, value = parameters.key?('format'), parameters['format']
        env[ACCEPT] = env['HTTP_ACCEPT']&.dup&.freeze
        env[POLICY] = { configuration: @configuration, vary: [] }
        begin
          request.formats = [:html]
        ensure
          present ? parameters['format'] = value : parameters.delete('format')
        end
        @app.call(env)
      end
    end

    module Policy
      module_function
      def apply(env, headers)
        state = env[POLICY]
        return unless state
        fields = [headers['vary'], *state[:vary], 'Accept', *state[:configuration].vary]
          .compact.join(',').split(',').map { |v| v.strip }.reject(&:empty?)
        headers['vary'] = fields.include?('*') ? '*' : fields.uniq(&:downcase).join(', ')
        headers['cache-control'] = 'private, no-store'
        headers['cdn-cache-control'] = 'no-store'
        headers['cloudflare-cdn-cache-control'] = 'no-store'
        headers.delete('etag'); headers.delete('last-modified')
        state[:vary] = [headers['vary']]
      end
      def body(body)
        return body unless body.respond_to?(:to_ary)
        (body.respond_to?(:to_path) ? FileBody : StreamBody).new(body)
      end
    end

    # Hide ONLY array coercion: never enumerate to generate an ETag. Preserve genuine file capability.
    class StreamBody
      def initialize(body) = @body = body
      def each(&block) = @body.each(&block)
      def close
        return if @closed
        @closed = true
        @body.close if @body.respond_to?(:close)
      end
    end
    class FileBody < StreamBody
      def to_path = @body.to_path
    end

    # Installed INSIDE Rack::ETag: response unwinds here before ETag/ConditionalGet.
    class BeforeValidators
      def initialize(app) = @app = app
      def call(env)
        status, headers, body = @app.call(env)
        if env[POLICY]
          Policy.apply(env, headers)
          body = Policy.body(body)
        end
        [status, headers, body]
      end
    end

    # Also wraps native exception middleware. Preserve status/body/cookies, never convert a native 304.
    class FinalHeaders < BeforeValidators; end
  end
end
