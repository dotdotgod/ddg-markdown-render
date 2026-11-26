package markdownrender

import "strings"

// EscapeMarkdownText escapes inline text only, not URLs, code, tables or templates.
func EscapeMarkdownText(value string) string {
	value = strings.ReplaceAll(strings.ReplaceAll(value, "\r\n", " "), "\r", " ")
	value = strings.ReplaceAll(value, "\n", " ")
	var result strings.Builder
	for _, c := range value {
		if strings.ContainsRune("\\`*_{}[]()<>#+.!|~=&-", c) {
			result.WriteByte('\\')
		}
		result.WriteRune(c)
	}
	return result.String()
}
