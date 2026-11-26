# frozen_string_literal: true
require 'minitest/autorun'
require 'json'
require 'rack/mock'
require 'rack/head'
require 'rack/etag'
require 'rack/conditional_get'
require 'rack/sendfile'
require 'tempfile'
require 'dotdotgod/markdown_render'

class HttpTest < Minitest::Test
  M = Dotdotgod::MarkdownRender
  JSON.parse(File.read(File.expand_path('../../../tests/fixtures/http/accept.json', __dir__))).each do |f|
    define_method('test_fixture_' + f['name'].gsub(/\W/, '_')) do
      expected = f['expected'].is_a?(String) ? f['expected'].to_sym : f['expected']
      assert_equal expected, M::Negotiation.negotiate(f['accept'], f['hasMarkdown'])
    end
  end
  def config(vary = ['Cookie']) = M::Configuration.new(has_markdown: true, vary: vary)
  def policy_env(method = 'GET') = { M::POLICY => { configuration: config, vary: [] }, 'REQUEST_METHOD' => method }
  def test_ascii_quoted_controls_and_escaping
    ["\n", "\r\n", " \t\n", "\u00a0", "text/markdown\n", "text/markdown;q=1\n", "\u00a0text/markdown", "text/maKdown", 'text/markdown;q=١'].each { |raw| assert_equal 400, M::Negotiation.negotiate(raw) }
    [0,1,8,10,13,31,127].each do |c|
      ['', '\\'].each do |escape|
        ['text/markdown;x=', 'text/markdown;q=1;x='].each { |prefix| assert_equal 400, M::Negotiation.negotiate(prefix + '"' + escape + c.chr + '"') }
      end
    end
    ['a,b;c', "a\tb", 'é', 'escaped\\"quote'].each { |v| assert_equal :markdown, M::Negotiation.negotiate('text/markdown;q=1;x="' + v + '"') }
    assert_equal '\\[x\\]\\<\\& \\# 한글', M::Negotiation.escape_markdown_text("[x]<&\r\n# 한글")
  end
  def test_deep_immutable_configuration
    input = [+'Cookie']; c = config(input); input[0].replace('Changed'); input << 'Later'
    assert_equal ['Cookie'], c.vary
    assert c.frozen?; assert c.vary.frozen?; assert c.vary.first.frozen?
    ['', 'bad name', "X-Test\n", 'X-Key', nil].each { |v| assert_raises(ArgumentError) { config([v]) } }
  end
  def test_public_format_setter_restores_presence_value_identity
    [[:absent,nil],[:present,nil],[:present,false],[:present,'json'],[:present,[]],[:present,{'a'=>'json'}]].each do |presence,value|
      env = Rack::MockRequest.env_for('/documents/x', 'HTTP_ACCEPT' => 'broken')
      parameters = ActionDispatch::Request.new(env).parameters
      parameters['format'] = value if presence == :present
      original = parameters['format']
      M::Registration.new(->(e) {
        r = ActionDispatch::Request.new(e)
        assert_equal presence == :present, r.parameters.key?('format')
        assert_same original, r.parameters['format'] if presence == :present
        assert_equal Mime[:html], r.format
        assert_equal 'broken', e['HTTP_ACCEPT']; assert_equal 'broken', e[M::ACCEPT]
        [200,{},[]]
      }, config).call(env)
    end
    env = Rack::MockRequest.env_for('/doc', method: 'POST', 'HTTP_ACCEPT'=>'broken')
    M::Registration.new(->(e) { refute e.key?(M::POLICY); [202,{},[]] },config).call(env)
  end
  class Resource
    attr_reader :reads, :closes
    def initialize(fail = false) = (@reads = 0; @closes = 0; @fail = fail)
    def to_ary = raise('must never coerce body')
    def each
      @reads += 1
      yield 'native'
      raise 'iteration failure' if @fail
    end
    def close = @closes += 1
  end
  class FileResource < Resource
    def to_path = '/native/path'
  end
  def test_body_capabilities_ownership_and_failure
    [Resource.new, FileResource.new].each do |body|
      wrapped = M::Policy.body(body)
      refute wrapped.respond_to?(:to_ary)
      assert_equal body.respond_to?(:to_path), wrapped.respond_to?(:to_path)
      assert_equal '/native/path', wrapped.to_path if body.respond_to?(:to_path)
      assert_equal 0, body.reads
      values = []; wrapped.each { |v| values << v }; assert_equal ['native'], values
      wrapped.close; wrapped.close; assert_equal 1, body.closes
    end
    b = Resource.new(true); wrapped = M::Policy.body(b)
    assert_raises(RuntimeError) { wrapped.each { |_| } }; wrapped.close
    assert_equal 1, b.reads; assert_equal 1, b.closes
    b = Resource.new; response = Rack::Head.new(M::BeforeValidators.new(->(_) { [200,{},b] })).call(policy_env('HEAD'))
    response[2].close if response[2].respond_to?(:close)
    assert_equal 0,b.reads; assert_equal 1,b.closes
  end
  def test_conditional_requests_and_unregistered_identity
    app = Rack::ConditionalGet.new(Rack::ETag.new(M::BeforeValidators.new(->(_) { [200, {'etag'=>'host','last-modified'=>'Wed, 01 Jan 2031 00:00:00 GMT'}, ['native']] })))
    env = policy_env; env['HTTP_IF_NONE_MATCH']='host'
    status,headers,body = app.call(env)
    assert_equal 200,status; assert_nil headers['etag']; assert_nil headers['last-modified']; assert_equal 'private, no-store',headers['cache-control']
    output=[];body.each { |v| output << v }; assert_equal ['native'],output
    body = Resource.new
    response = [202,{},body]; actual=M::FinalHeaders.new(->(_) {response}).call({})
    assert_same body, actual[2]; assert_equal({},actual[1])
    # An explicit host fresh_when 304 is never relabeled 200 by final headers.
    assert_equal 304,M::FinalHeaders.new(->(_) {[304,{},[]]}).call(policy_env)[0]
  end
  def test_genuine_file_capability_through_native_sendfile_and_head
    Tempfile.create('rails-native-body') do |file|
      file.write('native file'); file.flush
      body_class = Class.new(Resource) do
        def initialize(path) = (super(false); @path = path)
        def to_path = @path
      end
      %w[GET HEAD].each do |method|
        body = body_class.new(file.path)
        app = Rack::Head.new(Rack::Sendfile.new(M::BeforeValidators.new(->(_) { [200, {}, body] }), 'x-sendfile'))
        status,headers,output = app.call(policy_env(method))
        assert_equal 200,status; assert_equal File.expand_path(file.path),headers['x-sendfile']
        assert_equal '0',headers['content-length']; assert_equal 0,body.reads
        output.each { |_| flunk 'accelerated body must be empty' }; output.close if output.respond_to?(:close)
        assert_equal 1,body.closes
      end
    end
  end
  def test_native_304_closes_unread_body
    body = Resource.new
    response = Rack::ConditionalGet.new(->(_) { [200, {'etag'=>'"actual"'}, body] }).call('REQUEST_METHOD'=>'GET','HTTP_IF_NONE_MATCH'=>'"actual"')
    assert_equal 304,response[0]; assert_equal 0,body.reads; assert_equal 1,body.closes
    output=[];response[2].each { |v| output << v }; assert_empty output
  end
  def test_final_vary_errors_and_head_native_body
    env=policy_env;env[M::POLICY][:vary]=['Cookie']
    response=M::FinalHeaders.new(->(_) {[500,{'vary'=>'Origin, origin','set-cookie'=>['a=1','b=2']},['host generic']]}).call(env)
    assert_equal 'Origin, Cookie, Accept',response[1]['vary'];assert_equal ['a=1','b=2'],response[1]['set-cookie']
    env[M::POLICY][:vary]=['*'];assert_equal '*',M::FinalHeaders.new(->(_) {[401,{},[]]}).call(env)[1]['vary']
  end
end
