//! Charset decoding, HTML sanitization, relative URI resolution, and MIME helpers.

use std::collections::HashSet;

use chardetng::EncodingDetector;

/// Decodes arbitrary byte slices to UTF-8 using BOM check -> `chardetng` -> `encoding_rs`.
/// Returns `(decoded_text, detected_charset_name)`.
#[must_use]
pub fn decode_text_auto(bytes: &[u8]) -> (String, String) {
    if let Ok(utf8) = std::str::from_utf8(bytes) {
        return (
            utf8.trim_start_matches('\u{feff}').to_string(),
            "utf-8".to_string(),
        );
    }

    let mut detector = EncodingDetector::new();
    let sample_len = bytes.len().min(64 * 1024);
    detector.feed(&bytes[..sample_len], bytes.len() == sample_len);
    let encoding = detector.guess(None, true);
    let (decoded, _, _) = encoding.decode(bytes);
    (
        decoded.trim_start_matches('\u{feff}').to_string(),
        encoding.name().to_ascii_lowercase(),
    )
}

/// Sanitizes untrusted book HTML/XHTML using `ammonia`, stripping `<script>`, event handlers,
/// and dangerous URI schemes while keeping semantic typography, images, links, and IDs intact.
#[must_use]
pub fn sanitize_book_html(raw_html: &str) -> String {
    let mut builder = ammonia::Builder::default();
    let extra_tags = [
        "section",
        "article",
        "aside",
        "header",
        "footer",
        "main",
        "figure",
        "figcaption",
        "ruby",
        "rt",
        "rp",
        "mark",
        "small",
        "sub",
        "sup",
        "abbr",
        "cite",
        "dfn",
        "kbd",
        "samp",
        "var",
        "time",
        "details",
        "summary",
        "svg",
        "image",
    ];
    builder.add_tags(extra_tags);
    builder.add_generic_attributes(["id", "class", "lang", "dir", "title", "role"]);
    builder.add_tag_attributes("img", ["src", "alt", "width", "height"]);
    builder.add_tag_attributes("image", ["href", "xlink:href", "width", "height"]);
    builder.add_tag_attributes("a", ["href", "name"]);
    builder.add_tag_attributes("td", ["colspan", "rowspan"]);
    builder.add_tag_attributes("th", ["colspan", "rowspan", "scope"]);

    let schemes: HashSet<&str> = HashSet::from(["http", "https", "mailto", "haread", "data"]);
    // Keep standard safe URL schemes plus custom `haread` scheme
    builder.url_schemes(schemes);
    builder.url_relative(ammonia::UrlRelative::PassThrough);

    builder.clean(raw_html).to_string()
}

/// Resolves a relative asset path inside an archive relative to a section's base directory.
/// Normalizes `..` and `.` segments and strips leading slashes.
#[must_use]
pub fn resolve_relative_path(base_dir: &str, relative: &str) -> String {
    let clean_rel = relative
        .split('#')
        .next()
        .unwrap_or(relative)
        .split('?')
        .next()
        .unwrap_or(relative)
        .replace('\\', "/");

    let combined = if clean_rel.starts_with('/') || base_dir.is_empty() {
        clean_rel.trim_start_matches('/').to_string()
    } else {
        format!("{}/{}", base_dir.trim_end_matches('/'), clean_rel)
    };

    let mut stack: Vec<&str> = Vec::new();
    for segment in combined.split('/') {
        match segment {
            "" | "." => {}
            ".." => {
                stack.pop();
            }
            seg => stack.push(seg),
        }
    }
    stack.join("/")
}

/// Rewrites relative `src="..."` and `href="..."` (on `<img>`, `<image>`, `<source>`)
/// into a custom prefix such as `haread://localhost/book/<id>/asset/<resolved_path>`.
#[must_use]
pub fn rewrite_html_asset_urls(html: &str, base_dir: &str, asset_url_prefix: &str) -> String {
    let prefix = asset_url_prefix.trim_end_matches('/');
    let mut output = String::with_capacity(html.len() + 256);
    let mut rest = html;

    while let Some(pos) = find_next_src_attr(rest) {
        let (attr_start, quote, val_start) = pos;
        output.push_str(&rest[..val_start]);
        let after_val = &rest[val_start..];
        let Some(val_end) = after_val.find(quote) else {
            output.push_str(after_val);
            return output;
        };
        let raw_val = after_val[..val_end].trim();
        let lower = raw_val.to_ascii_lowercase();
        let is_external = lower.starts_with("http://")
            || lower.starts_with("https://")
            || lower.starts_with("data:")
            || lower.starts_with("haread:")
            || lower.starts_with('#')
            || lower.is_empty();

        if is_external {
            output.push_str(&after_val[..val_end]);
        } else {
            let resolved = resolve_relative_path(base_dir, raw_val);
            output.push_str(prefix);
            output.push('/');
            output.push_str(&resolved);
        }

        // Advance past closing quote
        let consumed = val_start + val_end;
        let _ = attr_start;
        rest = &rest[consumed..];
    }

    output.push_str(rest);
    output
}

fn find_next_src_attr(input: &str) -> Option<(usize, char, usize)> {
    let bytes = input.as_bytes();
    let len = bytes.len();
    let mut i = 0;
    while i + 5 < len {
        // Match `src="` or `src='` preceded by whitespace
        if (bytes[i] == b's' || bytes[i] == b'S')
            && (bytes[i + 1] == b'r' || bytes[i + 1] == b'R')
            && (bytes[i + 2] == b'c' || bytes[i + 2] == b'C')
            && bytes[i + 3] == b'='
            && (bytes[i + 4] == b'"' || bytes[i + 4] == b'\'')
            && (i == 0 || bytes[i - 1].is_ascii_whitespace())
        {
            return Some((i, bytes[i + 4] as char, i + 5));
        }
        i += 1;
    }
    None
}

/// Extracts inner content of `<body>...</body>` if present, otherwise returns the input trimmed.
#[must_use]
pub fn extract_body_inner(html: &str) -> &str {
    let lower = html.to_ascii_lowercase();
    if let Some(body_open) = lower.find("<body")
        && let Some(open_end_rel) = lower[body_open..].find('>')
    {
        let start = body_open + open_end_rel + 1;
        if let Some(body_close_rel) = lower[start..].rfind("</body>") {
            return &html[start..start + body_close_rel];
        }
        return &html[start..];
    }
    html
}

/// Strips HTML tags and collapses whitespace for FTS5 indexing and progress snippets.
#[must_use]
pub fn strip_html_to_plain_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len() / 2);
    let mut in_tag = false;
    let mut last_was_space = true;

    for ch in html.chars() {
        match ch {
            '<' => {
                in_tag = true;
                if !last_was_space {
                    out.push(' ');
                    last_was_space = true;
                }
            }
            '>' => in_tag = false,
            _ if !in_tag => {
                if ch.is_whitespace() {
                    if !last_was_space {
                        out.push(' ');
                        last_was_space = true;
                    }
                } else {
                    out.push(ch);
                    last_was_space = false;
                }
            }
            _ => {}
        }
    }

    out.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .trim()
        .to_string()
}

/// Escapes plain text for safe insertion inside HTML elements.
#[must_use]
pub fn escape_html(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

/// Guesses standard MIME type from a file path or extension.
#[must_use]
pub fn guess_mime_type(path: &str) -> &'static str {
    let ext = path
        .rsplit('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase();
    match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "svg" => "image/svg+xml",
        "css" => "text/css; charset=utf-8",
        "html" | "htm" | "xhtml" => "text/html; charset=utf-8",
        "xml" | "opf" | "ncx" => "application/xml; charset=utf-8",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "pdf" => "application/pdf",
        _ => "application/octet-stream",
    }
}

/// Guesses a clean image extension (`.jpg`, `.png`, `.webp`, etc.) from MIME type or magic bytes.
#[must_use]
pub fn guess_image_extension(mime: &str, bytes: &[u8]) -> &'static str {
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) || mime.contains("png") {
        "png"
    } else if bytes.starts_with(b"RIFF") && bytes.len() >= 12 && &bytes[8..12] == b"WEBP"
        || mime.contains("webp")
    {
        "webp"
    } else if bytes.starts_with(b"GIF8") || mime.contains("gif") {
        "gif"
    } else {
        "jpg"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_relative_archive_paths_safely() {
        assert_eq!(
            resolve_relative_path("OEBPS/Text", "../Images/cover.jpg"),
            "OEBPS/Images/cover.jpg"
        );
        assert_eq!(
            resolve_relative_path("", "./ch1/fig.png#top"),
            "ch1/fig.png"
        );
        assert_eq!(
            resolve_relative_path("Text", "../../../../etc/passwd"),
            "etc/passwd"
        );
    }

    #[test]
    fn sanitizes_scripts_and_rewrites_image_srcs() {
        let dirty = r#"<p>Hello</p><script>alert(1)</script><img src="../img/a.png" alt="fig">"#;
        let clean = sanitize_book_html(dirty);
        assert!(!clean.contains("<script"));
        assert!(clean.contains("<p>Hello</p>"));

        let rewritten = rewrite_html_asset_urls(
            &clean,
            "OEBPS/Text",
            "http://haread.localhost/book/b1/asset",
        );
        assert!(rewritten.contains("http://haread.localhost/book/b1/asset/OEBPS/img/a.png"));
    }
}
