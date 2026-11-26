# frozen_string_literal: true

module Dotdotgod
  module MarkdownRender
    # Strict Accept parser. Missing or SP/HTAB-only input selects HTML; comma-only lists remain invalid.
    module Negotiation
      TOKEN = /\A[!#$%&'*+.^_`|~0-9A-Za-z-]+\z/n
      QUALITY = /\A(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)\z/n
      module_function

      def split(value, separator)
        parts = []; quoted = false; escaped = false; start = 0
        value.bytes.each_with_index do |c, index|
          if escaped then escaped = false
          elsif quoted && c == 92 then escaped = true
          elsif c == 34 then quoted = !quoted
          elsif !quoted && c == separator
            parts << value.byteslice(start, index - start).gsub(/\A[ \t]+|[ \t]+\z/n, '')
            start = index + 1
          end
        end
        return nil if quoted || escaped
        parts << value.byteslice(start..).gsub(/\A[ \t]+|[ \t]+\z/n, '')
      end

      def parameter(raw)
        return raw if TOKEN.match?(raw)
        return nil unless raw.bytesize >= 2 && raw.getbyte(0) == 34 && raw.getbyte(-1) == 34
        result = +''.b; index = 1
        while index < raw.bytesize - 1
          c = raw.getbyte(index)
          return nil if c == 34
          if c == 92
            index += 1
            return nil if index >= raw.bytesize - 1
            c = raw.getbyte(index)
          end
          return nil if (c < 32 && c != 9) || c == 127
          result << c; index += 1
        end
        result
      end

      def parse(accept)
        entries = split(accept.b, 44)
        return nil unless entries
        ranges = []
        entries.each do |entry|
          next if entry.empty?
          fields = split(entry, 59)
          return nil unless fields
          media = fields.shift.split('/', -1)
          return nil unless media.length == 2 && media.all? { |v| TOKEN.match?(v) } && !(media[0] == '*' && media[1] != '*')
          parameters = {}; names = {}; quality = 1.0; seen_quality = false
          fields.each do |field|
            name, raw = field.split('=', 2)
            return nil unless raw
            name = name.gsub(/\A[ \t]+|[ \t]+\z/n, '').downcase
            raw = raw.gsub(/\A[ \t]+|[ \t]+\z/n, '')
            return nil unless TOKEN.match?(name) && !names[name]
            names[name] = true
            if name == 'q'
              return nil unless QUALITY.match?(raw)
              quality = raw.to_f; seen_quality = true
            else
              value = parameter(raw)
              return nil unless value
              parameters[name] = value unless seen_quality
            end
          end
          ranges << [media[0].downcase, media[1].downcase, parameters, quality]
        end
        ranges.empty? ? nil : ranges
      end

      def quality(ranges, subtype)
        rank = -1; result = 0.0
        ranges.each do |type, sub, parameters, value|
          next unless ['*', 'text'].include?(type) && ['*', subtype].include?(sub)
          next if parameters.any? { |key, val| key != 'charset' || val.downcase != 'utf-8' }
          specificity = (type == '*' ? 0 : sub == '*' ? 1 : 2) * 1000 + parameters.length
          if specificity > rank then rank = specificity; result = value
          elsif specificity == rank then result = [result, value].max
          end
        end
        result
      end

      def negotiate(accept, has_markdown = true)
        return :html if accept.nil? || /\A[ \t]*\z/n.match?(accept.b)
        ranges = parse(accept)
        return 400 unless ranges
        html = quality(ranges, 'html'); markdown = has_markdown ? quality(ranges, 'markdown') : 0
        return 406 if html.zero? && markdown.zero?
        markdown > html ? :markdown : :html
      end

      # Inline text only; URLs/code/tables/template source require their own encoding.
      def escape_markdown_text(value)
        value.gsub(/\r\n|[\r\n]/, ' ').gsub(/[\\`*_{}\[\]()#+\-.!|><&]/) { |c| '\\' + c }
      end
    end
  end
end
