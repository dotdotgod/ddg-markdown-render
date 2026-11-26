<?php
namespace Dotdotgod\MarkdownRender\Laravel;

/** Strict raw Accept negotiation, independent of the framework's media parser. */
final class Negotiation
{
    public static function token(string $value): bool
    {
        return preg_match('/\A[!#$%&\x27*+.^_`|~0-9A-Za-z-]+\z/D', $value) === 1;
    }

    private static function split(string $value, string $separator): ?array
    {
        $parts = []; $quoted = false; $escaped = false; $start = 0;
        for ($i = 0; $i < strlen($value); $i++) {
            $c = $value[$i];
            if ($escaped) $escaped = false;
            elseif ($quoted && $c === '\\') $escaped = true;
            elseif ($c === '"') $quoted = !$quoted;
            elseif (!$quoted && $c === $separator) { $parts[] = trim(substr($value, $start, $i - $start), " \t"); $start = $i + 1; }
        }
        if ($quoted || $escaped) return null;
        $parts[] = trim(substr($value, $start), " \t");
        return $parts;
    }

    private static function parameter(string $raw): ?string
    {
        if (self::token($raw)) return $raw;
        if (strlen($raw) < 2 || $raw[0] !== '"' || $raw[-1] !== '"') return null;
        $result = '';
        for ($i = 1; $i < strlen($raw) - 1; $i++) {
            $c = $raw[$i];
            if ($c === '"') return null;
            if ($c === '\\') { $i++; if ($i >= strlen($raw) - 1) return null; $c = $raw[$i]; }
            $byte = ord($c);
            if (($byte < 32 && $byte !== 9) || $byte === 127) return null;
            $result .= $c;
        }
        return $result;
    }

    private static function parse(string $accept): ?array
    {
        $entries = self::split($accept, ',');
        if ($entries === null) return null;
        $ranges = [];
        foreach ($entries as $entry) {
            if ($entry === '') continue;
            $fields = self::split($entry, ';');
            if ($fields === null) return null;
            $media = explode('/', array_shift($fields));
            if (count($media) !== 2 || !self::token($media[0]) || !self::token($media[1]) || ($media[0] === '*' && $media[1] !== '*')) return null;
            [$type, $subtype] = array_map('strtolower', $media);
            $parameters = []; $names = []; $quality = 1.0; $seenQuality = false;
            foreach ($fields as $field) {
                $equal = strpos($field, '=');
                if ($equal === false || $equal < 1) return null;
                $name = strtolower(trim(substr($field, 0, $equal), " \t")); $raw = trim(substr($field, $equal + 1), " \t");
                if (!self::token($name) || isset($names[$name])) return null;
                $names[$name] = true;
                if ($name === 'q') {
                    if (preg_match('/\A(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)\z/D', $raw) !== 1) return null;
                    $quality = (float) $raw; $seenQuality = true;
                } else {
                    $value = self::parameter($raw);
                    if ($value === null) return null;
                    if (!$seenQuality) $parameters[$name] = $value;
                }
            }
            $ranges[] = compact('type', 'subtype', 'parameters', 'quality');
        }
        return $ranges === [] ? null : $ranges;
    }

    private static function quality(array $ranges, string $subtype): float
    {
        $rank = -1; $quality = 0.0;
        foreach ($ranges as $range) {
            if (!in_array($range['type'], ['*', 'text'], true) || !in_array($range['subtype'], ['*', $subtype], true)) continue;
            foreach ($range['parameters'] as $name => $value) if ($name !== 'charset' || strtolower($value) !== 'utf-8') continue 2;
            $specificity = ($range['type'] === '*' ? 0 : ($range['subtype'] === '*' ? 1 : 2)) * 1000 + count($range['parameters']);
            if ($specificity > $rank) { $rank = $specificity; $quality = $range['quality']; }
            elseif ($specificity === $rank) $quality = max($quality, $range['quality']);
        }
        return $quality;
    }

    /** Missing or SP/HTAB-only selects HTML. Join repeated fields; comma-only lists remain invalid. */
    public static function negotiate(?string $accept, bool $hasMarkdown = true): string|int
    {
        if ($accept === null || trim($accept, " \t") === '') return 'html';
        $ranges = self::parse($accept);
        if ($ranges === null) return 400;
        $html = self::quality($ranges, 'html'); $markdown = $hasMarkdown ? self::quality($ranges, 'markdown') : 0;
        if ($html === 0.0 && $markdown == 0) return 406;
        return $markdown > $html ? 'markdown' : 'html';
    }

    /** Inline text only, not URLs, code, tables or template source. */
    public static function escapeMarkdownText(string $text): string
    {
        $text = str_replace(["\r\n", "\r", "\n"], ' ', $text);
        return strtr($text, array_combine(str_split('\\`*_{}[]()#+-.!|><&'), array_map(fn ($c) => '\\'.$c, str_split('\\`*_{}[]()#+-.!|><&'))));
    }
}
