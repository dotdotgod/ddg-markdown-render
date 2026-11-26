# frozen_string_literal: true

module Dotdotgod
  module MarkdownRender
    module Controller
      extend ActiveSupport::Concern
      class_methods do
        # Explicit action list; no routes are discovered and no credential policy is installed.
        def markdown_documents(*actions, has_markdown: true, vary: [])
          raise ArgumentError, 'Explicit actions required' if actions.empty?
          configuration = Configuration.new(has_markdown: has_markdown, vary: vary)
          use Registration, configuration, only: actions
        end
      end

      # Call INSIDE the action after host callbacks/resource authorization. A gate uses ordinary
      # render/redirect/head to deny, and any performed host response prevents selection/loading.
      def render_document(load:, html:, markdown: nil, authorize: nil)
        return if performed?
        state = request.env[POLICY] or raise 'Register this document action'
        raise ArgumentError, 'Registration/view availability mismatch' unless state[:configuration].has_markdown == !markdown.nil?
        state[:vary] << response.headers['Vary'] if response.headers['Vary']
        instance_exec(&authorize) if authorize
        return if performed?
        selection = Negotiation.negotiate(request.env[ACCEPT], !markdown.nil?)
        if selection.is_a?(Integer)
          return render plain: selection == 400 ? 'Bad Request' : 'Not Acceptable', status: selection
        end
        data = instance_exec(&load)
        return if performed?
        if selection == :html
          instance_exec(data, &html)
        else
          text = instance_exec(data, &markdown)
          return if performed?
          raise TypeError, 'Markdown renderer must return a String' unless text.is_a?(String)
          render plain: text, content_type: 'text/markdown; charset=utf-8'
        end
      end
    end
  end
end
