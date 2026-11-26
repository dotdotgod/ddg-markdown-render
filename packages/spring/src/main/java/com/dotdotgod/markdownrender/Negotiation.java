package com.dotdotgod.markdownrender;

import java.util.*;
import java.util.regex.Pattern;

/** Strict representation negotiation; independent of Spring's permissive media parser. */
public final class Negotiation {
    private Negotiation() { }
    /** HTML, Markdown, malformed syntax, or no acceptable available representation. */
    public enum Selection {
        /** Ordinary HTML. */ HTML,
        /** Explicit Markdown. */ MARKDOWN,
        /** Malformed Accept. */ BAD_REQUEST,
        /** No acceptable available view. */ NOT_ACCEPTABLE
    }
    private static final Pattern TOKEN = Pattern.compile("[!#$%&'*+.^_`|~0-9A-Za-z-]+");
    private static final Pattern QUALITY = Pattern.compile("(?:0(?:\\.[0-9]{0,3})?|1(?:\\.0{0,3})?)");
    private record Range(String type, String subtype, Map<String, String> parameters, double quality) { }
    static boolean token(String value) { return value != null && TOKEN.matcher(value).matches(); }
    private static String trim(String value) { return value.replaceAll("\\A[ \\t]+|[ \\t]+\\z", ""); }
    private static List<String> split(String value, char separator) {
        var parts = new ArrayList<String>(); boolean quoted = false, escaped = false; int start = 0;
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (escaped) escaped = false;
            else if (quoted && c == '\\') escaped = true;
            else if (c == '"') quoted = !quoted;
            else if (!quoted && c == separator) { parts.add(trim(value.substring(start, i))); start = i + 1; }
        }
        if (quoted || escaped) return null;
        parts.add(trim(value.substring(start))); return parts;
    }
    private static String parameter(String raw) {
        if (token(raw)) return raw;
        if (raw.length() < 2 || raw.charAt(0) != '"' || raw.charAt(raw.length()-1) != '"') return null;
        var output = new StringBuilder();
        for (int i = 1; i < raw.length()-1; i++) {
            char c = raw.charAt(i);
            if (c == '"') return null;
            if (c == '\\') { i++; if (i >= raw.length()-1) return null; c = raw.charAt(i); }
            // HTTP quoted-text/pair: HTAB, SP, visible ASCII and obs-text bytes only.
            if (!(c == '\t' || c >= 0x20 && c <= 0x7e || c >= 0x80 && c <= 0xff)) return null;
            output.append(c);
        }
        return output.toString();
    }
    private static List<Range> parse(String value) {
        var entries = split(value, ','); if (entries == null) return null;
        var result = new ArrayList<Range>();
        for (var entry : entries) {
            if (entry.isEmpty()) continue;
            var fields = split(entry, ';'); if (fields == null) return null;
            var media = fields.getFirst().split("/", -1);
            if (media.length != 2 || !token(media[0]) || !token(media[1]) || media[0].equals("*") && !media[1].equals("*")) return null;
            media[0] = media[0].toLowerCase(Locale.ROOT); media[1] = media[1].toLowerCase(Locale.ROOT);
            var parameters = new HashMap<String, String>(); var names = new HashSet<String>(); double quality = 1; boolean seenQuality = false;
            for (var field : fields.subList(1, fields.size())) {
                int equal = field.indexOf('='); if (equal < 1) return null;
                var name = trim(field.substring(0, equal)); var raw = trim(field.substring(equal+1));
                if (!token(name)) return null;
                name = name.toLowerCase(Locale.ROOT);
                if (!names.add(name)) return null;
                if (name.equals("q")) { if (!QUALITY.matcher(raw).matches()) return null; quality = Double.parseDouble(raw); seenQuality = true; }
                else { var parsed = parameter(raw); if (parsed == null) return null; if (!seenQuality) parameters.put(name, parsed); }
            }
            result.add(new Range(media[0], media[1], parameters, quality));
        }
        return result.isEmpty() ? null : result;
    }
    private static double quality(List<Range> ranges, String subtype) {
        int rank = -1; double result = 0;
        for (var range : ranges) {
            if (!range.type.equals("*") && !range.type.equals("text") || !range.subtype.equals("*") && !range.subtype.equals(subtype) ||
                range.parameters.entrySet().stream().anyMatch(p -> !p.getKey().equals("charset") || !p.getValue().equalsIgnoreCase("utf-8"))) continue;
            int specificity = (range.type.equals("*") ? 0 : range.subtype.equals("*") ? 1 : 2) * 1000 + range.parameters.size();
            if (specificity > rank) { rank = specificity; result = range.quality; } else if (specificity == rank) result = Math.max(result, range.quality);
        }
        return result;
    }
    /**
     * Negotiate raw Accept. Missing or SP/HTAB-only selects HTML; comma-only lists remain invalid. Join repeated fields.
     * @param accept raw combined field or null
     * @param hasMarkdown whether an explicit Markdown view exists
     * @return strict selection, with HTML preferred on ties
     */
    public static Selection negotiate(String accept, boolean hasMarkdown) {
        if (accept == null || trim(accept).isEmpty()) return Selection.HTML;
        var ranges = parse(accept); if (ranges == null) return Selection.BAD_REQUEST;
        double html = quality(ranges, "html"), markdown = hasMarkdown ? quality(ranges, "markdown") : 0;
        if (html == 0 && markdown == 0) return Selection.NOT_ACCEPTABLE;
        return markdown > html ? Selection.MARKDOWN : Selection.HTML;
    }
    /**
     * Escape dynamic inline text, not URLs, code, tables or template source.
     * @param value host-approved inline text
     * @return escaped single-line Markdown text
     */
    public static String escapeMarkdownText(String value) {
        var output = new StringBuilder();
        for (char c : value.replace("\r\n", " ").replace('\r', ' ').replace('\n', ' ').toCharArray()) {
            if ("\\`*_{}[]()#+-.!|><&".indexOf(c) >= 0) output.append('\\'); output.append(c);
        }
        return output.toString();
    }
}
