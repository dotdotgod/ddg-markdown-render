# frozen_string_literal: true
require 'active_support/concern'
require 'action_controller/railtie'
require_relative 'markdown_render/negotiation'
require_relative 'markdown_render/policy'
require_relative 'markdown_render/controller'

module Dotdotgod
  module MarkdownRender
    VERSION = '0.1.0.alpha.0'
    ActiveSupport.on_load(:action_controller_base) { include Dotdotgod::MarkdownRender::Controller }
    class Railtie < Rails::Railtie
      initializer 'dotdotgod.markdown_render.middleware' do |app|
        app.middleware.insert_before 0, FinalHeaders
        app.middleware.insert_after Rack::ETag, BeforeValidators
      end
    end
  end
end
