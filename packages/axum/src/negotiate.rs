use axum::http::{HeaderMap, StatusCode, header};

/// Explicit representation; missing Accept and effective-quality ties select HTML.
#[derive(Debug, PartialEq, Eq)]
pub enum Selection {
    Html,
    Markdown,
}

pub(crate) fn token(value: &str) -> bool {
    !value.is_empty()
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"!#$%&'*+.^_`|~-".contains(&b))
}
fn trim(value: &str) -> &str {
    value.trim_matches([' ', '\t'])
}
fn split(value: &str, separator: u8) -> Option<Vec<&str>> {
    let (mut quoted, mut escaped, mut start) = (false, false, 0);
    let mut parts = Vec::new();
    for (i, b) in value.bytes().enumerate() {
        if escaped {
            escaped = false;
        } else if quoted && b == b'\\' {
            escaped = true;
        } else if b == b'"' {
            quoted = !quoted;
        } else if !quoted && b == separator {
            parts.push(trim(&value[start..i]));
            start = i + 1;
        }
    }
    if quoted || escaped {
        return None;
    }
    parts.push(trim(&value[start..]));
    Some(parts)
}
fn parameter(raw: &str) -> Option<String> {
    if token(raw) {
        return Some(raw.to_owned());
    }
    let bytes = raw.as_bytes();
    if bytes.len() < 2 || bytes[0] != b'"' || *bytes.last()? != b'"' {
        return None;
    }
    let mut result = Vec::new();
    let mut i = 1;
    while i < bytes.len() - 1 {
        let mut b = bytes[i];
        if b == b'"' {
            return None;
        }
        if b == b'\\' {
            i += 1;
            if i >= bytes.len() - 1 {
                return None;
            }
            b = bytes[i];
        }
        if (b < 32 && b != 9) || b == 127 {
            return None;
        }
        result.push(b);
        i += 1;
    }
    String::from_utf8(result).ok()
}
fn quality_value(raw: &str) -> Option<u16> {
    let (whole, fraction) = raw.split_once('.').unwrap_or((raw, ""));
    if !matches!(whole, "0" | "1")
        || fraction.len() > 3
        || !fraction.bytes().all(|b| b.is_ascii_digit())
    {
        return None;
    }
    if whole == "1" {
        return fraction.bytes().all(|b| b == b'0').then_some(1000);
    }
    let number = if fraction.is_empty() {
        0
    } else {
        fraction.parse::<u16>().ok()?
    };
    Some(number * 10u16.pow(3 - fraction.len() as u32))
}
struct Range {
    kind: String,
    subtype: String,
    parameters: Vec<(String, String)>,
    quality: u16,
}
fn parse(accept: &str) -> Option<Vec<Range>> {
    let mut ranges = Vec::new();
    for entry in split(accept, b',')? {
        if entry.is_empty() {
            continue;
        }
        let fields = split(entry, b';')?;
        let (kind, subtype) = fields[0].split_once('/')?;
        if !token(kind) || !token(subtype) || kind == "*" && subtype != "*" {
            return None;
        }
        let mut range = Range {
            kind: kind.to_ascii_lowercase(),
            subtype: subtype.to_ascii_lowercase(),
            parameters: Vec::new(),
            quality: 1000,
        };
        let mut names = Vec::new();
        let mut seen_quality = false;
        for field in &fields[1..] {
            let (name, raw) = field.split_once('=')?;
            let name = trim(name).to_ascii_lowercase();
            let raw = trim(raw);
            if !token(&name) || names.contains(&name) {
                return None;
            }
            names.push(name.clone());
            if name == "q" {
                range.quality = quality_value(raw)?;
                seen_quality = true;
            } else {
                let value = parameter(raw)?;
                if !seen_quality {
                    range.parameters.push((name, value));
                }
            }
        }
        ranges.push(range);
    }
    (!ranges.is_empty()).then_some(ranges)
}
fn quality(ranges: &[Range], subtype: &str) -> u16 {
    let mut rank = None;
    let mut result = 0;
    for range in ranges {
        if !matches!(range.kind.as_str(), "*" | "text")
            || range.subtype != "*" && range.subtype != subtype
            || range
                .parameters
                .iter()
                .any(|(k, v)| k != "charset" || !v.eq_ignore_ascii_case("utf-8"))
        {
            continue;
        }
        let specificity = (
            if range.kind == "*" {
                0
            } else if range.subtype == "*" {
                1
            } else {
                2
            },
            range.parameters.len(),
        );
        if rank.is_none_or(|r| specificity > r) {
            rank = Some(specificity);
            result = range.quality;
        } else if rank == Some(specificity) {
            result = result.max(range.quality);
        }
    }
    result
}
/// Missing or SP/HTAB-only selects HTML; malformed/comma-only is 400; unavailable is 406.
pub fn negotiate(accept: Option<&str>, has_markdown: bool) -> Result<Selection, StatusCode> {
    let Some(accept) = accept else {
        return Ok(Selection::Html);
    };
    if trim(accept).is_empty() {
        return Ok(Selection::Html);
    }
    let ranges = parse(accept).ok_or(StatusCode::BAD_REQUEST)?;
    let html = quality(&ranges, "html");
    let markdown = if has_markdown {
        quality(&ranges, "markdown")
    } else {
        0
    };
    if html == 0 && markdown == 0 {
        return Err(StatusCode::NOT_ACCEPTABLE);
    }
    Ok(if markdown > html {
        Selection::Markdown
    } else {
        Selection::Html
    })
}
/// Read every raw Accept field, rejecting non-ASCII bytes rather than silently losing a field.
pub fn select(headers: &HeaderMap, has_markdown: bool) -> Result<Selection, StatusCode> {
    if !headers.contains_key(header::ACCEPT) {
        return negotiate(None, has_markdown);
    }
    let values = headers
        .get_all(header::ACCEPT)
        .iter()
        .map(|v| v.to_str().map_err(|_| StatusCode::BAD_REQUEST))
        .collect::<Result<Vec<_>, _>>()?;
    negotiate(Some(&values.join(",")), has_markdown)
}
/// Escape dynamic inline text only, not URLs, code, tables or template source.
pub fn escape_markdown_text(value: &str) -> String {
    let mut result = String::new();
    for c in value
        .replace("\r\n", " ")
        .replace(['\r', '\n'], " ")
        .chars()
    {
        if "\\`*_{}[]()#+-.!|><&".contains(c) {
            result.push('\\');
        }
        result.push(c);
    }
    result
}
