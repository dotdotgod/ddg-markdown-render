using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Dotdotgod.MarkdownRender.AspNetCore;

/// <summary>A selected representation or strict HTTP negotiation rejection.</summary>
public enum Representation
{
    /// <summary>The ordinary host HTML view.</summary>
    Html,
    /// <summary>An explicit Markdown view.</summary>
    Markdown,
    /// <summary>Invalid Accept syntax.</summary>
    BadRequest = 400,
    /// <summary>No acceptable available representation.</summary>
    NotAcceptable = 406
}

/// <summary>Strict Accept negotiation and inline Markdown text escaping.</summary>
public static class Negotiation
{
    private static readonly Regex Token = new(@"\A[!#$%&'*+.^_`|~0-9A-Za-z-]+\z", RegexOptions.CultureInvariant);
    private static readonly Regex Quality = new(@"\A(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)\z", RegexOptions.CultureInvariant);
    private sealed record Range(string Type, string Subtype, Dictionary<string, string> Parameters, decimal Quality);

    internal static bool IsToken(string? value) => value is not null && Token.IsMatch(value);

    private static List<string>? Split(string value, char separator)
    {
        var result = new List<string>();
        var quoted = false; var escaped = false; var start = 0;
        for (var i = 0; i < value.Length; i++)
        {
            var c = value[i];
            if (escaped) escaped = false;
            else if (quoted && c == '\\') escaped = true;
            else if (c == '"') quoted = !quoted;
            else if (!quoted && c == separator) { result.Add(value[start..i].Trim(' ', '\t')); start = i + 1; }
        }
        if (quoted || escaped) return null;
        result.Add(value[start..].Trim(' ', '\t'));
        return result;
    }

    private static string? Parameter(string raw)
    {
        if (IsToken(raw)) return raw;
        if (raw.Length < 2 || raw[0] != '"' || raw[^1] != '"') return null;
        var result = new StringBuilder();
        for (var i = 1; i < raw.Length - 1; i++)
        {
            var c = raw[i];
            if (c is '\r' or '\n' or '"') return null;
            if (c == '\\') { i++; if (i >= raw.Length - 1 || raw[i] is '\r' or '\n') return null; c = raw[i]; }
            result.Append(c);
        }
        return result.ToString();
    }

    private static List<Range>? Parse(string accept)
    {
        if (accept.Contains('\r') || accept.Contains('\n')) return null;
        var entries = Split(accept, ',');
        if (entries is null) return null;
        var ranges = new List<Range>();
        foreach (var entry in entries.Where(x => x.Length > 0))
        {
            var fields = Split(entry, ';');
            if (fields is null) return null;
            var media = fields[0].Split('/');
            if (media.Length != 2 || !IsToken(media[0]) || !IsToken(media[1]) || media[0] == "*" && media[1] != "*") return null;
            media[0] = media[0].ToLowerInvariant(); media[1] = media[1].ToLowerInvariant();
            var parameters = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var quality = 1m; var seenQuality = false;
            foreach (var field in fields.Skip(1))
            {
                var equal = field.IndexOf('=');
                if (equal < 1) return null;
                var name = field[..equal].Trim(' ', '\t'); var raw = field[(equal + 1)..].Trim(' ', '\t');
                if (!IsToken(name) || !names.Add(name)) return null;
                if (name.Equals("q", StringComparison.OrdinalIgnoreCase))
                {
                    if (!Quality.IsMatch(raw)) return null;
                    quality = decimal.Parse(raw, CultureInfo.InvariantCulture); seenQuality = true;
                }
                else
                {
                    var value = Parameter(raw);
                    if (value is null) return null;
                    if (!seenQuality) parameters.Add(name, value);
                }
            }
            ranges.Add(new Range(media[0], media[1], parameters, quality));
        }
        return ranges.Count == 0 ? null : ranges;
    }

    private static decimal EffectiveQuality(IEnumerable<Range> ranges, string subtype)
    {
        var rank = -1; var result = 0m;
        foreach (var range in ranges)
        {
            if (range.Type is not ("*" or "text") || range.Subtype != "*" && range.Subtype != subtype ||
                range.Parameters.Any(p => !p.Key.Equals("charset", StringComparison.OrdinalIgnoreCase) || !p.Value.Equals("utf-8", StringComparison.OrdinalIgnoreCase))) continue;
            var specificity = (range.Type == "*" ? 0 : range.Subtype == "*" ? 1 : 2) * 1000 + range.Parameters.Count;
            if (specificity > rank) { rank = specificity; result = range.Quality; }
            else if (specificity == rank) result = Math.Max(result, range.Quality);
        }
        return result;
    }

    /// <summary>Missing or SP/HTAB-only Accept selects HTML. Join repeated fields; comma-only lists remain invalid.</summary>
    public static Representation Negotiate(string? accept, bool hasMarkdown = true)
    {
        if (accept is null || accept.Trim(' ', '\t').Length == 0) return Representation.Html;
        var ranges = Parse(accept);
        if (ranges is null) return Representation.BadRequest;
        var html = EffectiveQuality(ranges, "html"); var markdown = hasMarkdown ? EffectiveQuality(ranges, "markdown") : 0;
        if (html == 0 && markdown == 0) return Representation.NotAcceptable;
        return markdown > html ? Representation.Markdown : Representation.Html;
    }

    /// <summary>Escape dynamic inline text, not URLs, code, tables or template source.</summary>
    public static string EscapeMarkdownText(string value)
    {
        var result = new StringBuilder();
        foreach (var c in value.Replace("\r\n", " ").Replace('\r', ' ').Replace('\n', ' '))
        {
            if ("\\`*_{}[]()#+-.!|><&".Contains(c)) result.Append('\\');
            result.Append(c);
        }
        return result.ToString();
    }
}
