export type Representation = 'html' | 'markdown';
export type Negotiation = Representation | 400 | 406;

type Range = { type: string; subtype: string; parameters: [string, string][]; quality: number };
const token = /^[!#$%&'*+.^_`|~0-9a-z-]+$/i;

function split(value: string, separator: string): string[] | null {
  const parts: string[] = [];
  let quoted = false;
  let escaped = false;
  let start = 0;
  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    if (escaped) escaped = false;
    else if (quoted && character === '\\') escaped = true;
    else if (character === '"') quoted = !quoted;
    else if (!quoted && character === separator) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  return quoted || escaped ? null : [...parts, value.slice(start).trim()];
}

function parse(accept: string): Range[] | null {
  const entries = split(accept, ',');
  if (!entries) return null;
  const ranges: Range[] = [];
  for (const entry of entries.filter(Boolean)) {
    const fields = split(entry, ';');
    if (!fields) return null;
    const media = fields.shift()!.toLowerCase().split('/');
    const [type, subtype] = media;
    if (media.length !== 2 || !type || !subtype || !token.test(type) || !token.test(subtype)
      || (type === '*' && subtype !== '*')) return null;
    const parameters: [string, string][] = [];
    const names = new Set<string>();
    let quality = 1;
    let seenQuality = false;
    for (const field of fields) {
      const equal = field.indexOf('=');
      const name = field.slice(0, equal).trim().toLowerCase();
      const raw = field.slice(equal + 1).trim();
      if (equal < 1 || !token.test(name) || names.has(name)) return null;
      names.add(name);
      if (name === 'q') {
        if (!/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(raw)) return null;
        quality = Number(raw);
        seenQuality = true;
      } else {
        if (!token.test(raw) && !/^"(?:[^"\\\r\n]|\\[^\r\n])*"$/.test(raw)) return null;
        const value = raw.startsWith('"') ? raw.slice(1, -1).replace(/\\(.)/g, '$1') : raw;
        if (!seenQuality) parameters.push([name, value]);
      }
    }
    ranges.push({ type, subtype, parameters, quality });
  }
  return ranges.length ? ranges : null;
}

function quality(ranges: Range[], subtype: string): number {
  let specificity = -1;
  let result = 0;
  for (const range of ranges) {
    if ((range.type !== '*' && range.type !== 'text')
      || (range.subtype !== '*' && range.subtype !== subtype)
      || range.parameters.some(([name, value]) => name !== 'charset' || value.toLowerCase() !== 'utf-8')) continue;
    const rank = (range.type === '*' ? 0 : range.subtype === '*' ? 1 : 2) * 1000 + range.parameters.length;
    if (rank > specificity) {
      specificity = rank;
      result = range.quality;
    } else if (rank === specificity) result = Math.max(result, range.quality);
  }
  return result;
}

/** Strict syntax errors return 400; missing/empty Accept and equal quality prefer HTML. */
export function negotiate(accept: string | null, hasMarkdown = true): Negotiation {
  if (accept === null || !/[^ \t]/.test(accept)) return 'html';
  const ranges = parse(accept);
  if (!ranges) return 400;
  const html = quality(ranges, 'html');
  const markdown = hasMarkdown ? quality(ranges, 'markdown') : 0;
  if (html === 0 && markdown === 0) return 406;
  return markdown > html ? 'markdown' : 'html';
}
