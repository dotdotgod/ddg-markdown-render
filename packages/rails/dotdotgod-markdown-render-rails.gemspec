# frozen_string_literal: true
Gem::Specification.new do |spec|
  spec.name = 'dotdotgod-markdown-render-rails'
  spec.version = '0.1.0.alpha.0'
  spec.authors = ['dotdotgod']
  spec.summary = 'Unpublished explicit same-URL HTML/Markdown views for Rails'
  spec.description = 'Local-development opt-in Rails controller and native response integration; not yet published.'
  spec.license = 'Apache-2.0'
  spec.required_ruby_version = '>= 3.4.12', '< 3.5'
  spec.metadata['allowed_push_host'] = 'https://rubygems.org'
  spec.files = ['LICENSE', 'README.md', 'lib/dotdotgod/markdown_render.rb',
    'lib/dotdotgod/markdown_render/negotiation.rb', 'lib/dotdotgod/markdown_render/policy.rb',
    'lib/dotdotgod/markdown_render/controller.rb']
  spec.require_paths = ['lib']
  spec.add_dependency 'railties', '= 8.1.4'
  spec.add_dependency 'actionpack', '= 8.1.4'
  spec.add_dependency 'activesupport', '= 8.1.4'
  spec.add_dependency 'rack', '= 3.2.7'
end
