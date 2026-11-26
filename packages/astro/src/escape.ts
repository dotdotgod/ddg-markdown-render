/** Escape untrusted text in a single Markdown inline-text context, not URLs or code. */
export function escapeMarkdownText(value: string): string {
  return value.replace(/\r\n?|\n/g, ' ').replace(/[\\`*_{}\[\]()<>#+.!|~=&-]/g, '\\$&');
}
