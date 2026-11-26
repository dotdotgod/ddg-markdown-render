// Package markdownrender serves explicit HTML and Markdown views at the same URL.
// The ddg.local module path is a local-development identity, not a public repository.
package markdownrender

import (
	"regexp"
	"strconv"
	"strings"
)

// Negotiation is either a representation or an HTTP rejection status.
type Negotiation int

const (
	HTML Negotiation = iota
	Markdown
	BadRequest    Negotiation = 400
	NotAcceptable Negotiation = 406
)

var token = regexp.MustCompile("^[!#$%&'*+.^_`|~0-9a-zA-Z-]+$")
var qualityValue = regexp.MustCompile(`^(?:0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)$`)

type mediaRange struct {
	kind, subtype string
	parameters    map[string]string
	quality       float64
}

func splitQuoted(value string, separator byte) ([]string, bool) {
	var parts []string
	quoted, escaped, start := false, false, 0
	for i := 0; i < len(value); i++ {
		c := value[i]
		switch {
		case escaped:
			escaped = false
		case quoted && c == '\\':
			escaped = true
		case c == '"':
			quoted = !quoted
		case !quoted && c == separator:
			parts = append(parts, strings.TrimSpace(value[start:i]))
			start = i + 1
		}
	}
	return append(parts, strings.TrimSpace(value[start:])), !quoted && !escaped
}

func parameterValue(raw string) (string, bool) {
	if token.MatchString(raw) {
		return raw, true
	}
	if len(raw) < 2 || raw[0] != '"' || raw[len(raw)-1] != '"' {
		return "", false
	}
	var result strings.Builder
	for i := 1; i < len(raw)-1; i++ {
		c := raw[i]
		if c == '\r' || c == '\n' || c == '"' {
			return "", false
		}
		if c == '\\' {
			i++
			if i >= len(raw)-1 || raw[i] == '\r' || raw[i] == '\n' {
				return "", false
			}
			c = raw[i]
		}
		result.WriteByte(c)
	}
	return result.String(), true
}

func parseAccept(value string) ([]mediaRange, bool) {
	entries, ok := splitQuoted(value, ',')
	if !ok {
		return nil, false
	}
	var ranges []mediaRange
	for _, entry := range entries {
		if entry == "" {
			continue
		}
		fields, valid := splitQuoted(entry, ';')
		if !valid {
			return nil, false
		}
		media := strings.Split(strings.ToLower(fields[0]), "/")
		if len(media) != 2 || !token.MatchString(media[0]) || !token.MatchString(media[1]) || media[0] == "*" && media[1] != "*" {
			return nil, false
		}
		r := mediaRange{kind: media[0], subtype: media[1], quality: 1, parameters: map[string]string{}}
		names, seenQuality := map[string]bool{}, false
		for _, field := range fields[1:] {
			name, raw, found := strings.Cut(field, "=")
			name, raw = strings.ToLower(strings.TrimSpace(name)), strings.TrimSpace(raw)
			if !found || !token.MatchString(name) || names[name] {
				return nil, false
			}
			names[name] = true
			if name == "q" {
				if !qualityValue.MatchString(raw) {
					return nil, false
				}
				r.quality, _ = strconv.ParseFloat(raw, 64)
				seenQuality = true
			} else {
				value, valid := parameterValue(raw)
				if !valid {
					return nil, false
				}
				if !seenQuality {
					r.parameters[name] = value
				}
			}
		}
		ranges = append(ranges, r)
	}
	return ranges, len(ranges) > 0
}

func quality(ranges []mediaRange, subtype string) float64 {
	rank, result := -1, 0.0
	for _, r := range ranges {
		if r.kind != "*" && r.kind != "text" || r.subtype != "*" && r.subtype != subtype {
			continue
		}
		match := true
		for name, value := range r.parameters {
			if name != "charset" || !strings.EqualFold(value, "utf-8") {
				match = false
			}
		}
		if !match {
			continue
		}
		specificity := 2000 + len(r.parameters)
		if r.kind == "*" {
			specificity = len(r.parameters)
		} else if r.subtype == "*" {
			specificity = 1000 + len(r.parameters)
		}
		if specificity > rank {
			rank, result = specificity, r.quality
		} else if specificity == rank && r.quality > result {
			result = r.quality
		}
	}
	return result
}

// Negotiate accepts Header.Values("Accept"): missing or SP/HTAB-only input selects HTML.
// All repeated fields participate. Comma-only lists remain invalid; ties prefer HTML.
func Negotiate(accept []string, hasMarkdown bool) Negotiation {
	value := strings.Join(accept, ",")
	if strings.Trim(value, " \t") == "" {
		return HTML
	}
	ranges, ok := parseAccept(value)
	if !ok {
		return BadRequest
	}
	html, markdown := quality(ranges, "html"), 0.0
	if hasMarkdown {
		markdown = quality(ranges, "markdown")
	}
	if html == 0 && markdown == 0 {
		return NotAcceptable
	}
	if markdown > html {
		return Markdown
	}
	return HTML
}
