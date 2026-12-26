use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CoverSearchResult {
    pub thumb_url: String,
    pub full_url: String,
    pub title: String,
}

fn percent_encode(input: &str) -> String {
    let mut out = String::new();
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

fn unescape_html_attr(s: &str) -> String {
    s.replace("&quot;", "\"")
        .replace("&amp;", "&")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
}

fn extract_bing_images(html: &str) -> Vec<CoverSearchResult> {
    let mut results = Vec::new();
    let mut seen = std::collections::HashSet::new();
    let marker = "m=\"{";
    let mut rest = html;

    while let Some(pos) = rest.find(marker) {
        let after = &rest[pos + 3..];
        let Some(end) = after.find("\"") else {
            break;
        };
        let raw_json = unescape_html_attr(&after[..end]);
        rest = &after[end + 1..];

        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw_json) {
            let turl = val
                .get("turl")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let murl = val
                .get("murl")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let title = val
                .get("t")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();

            let primary = if !turl.is_empty() { turl.clone() } else { murl.clone() };
            let full = if !murl.is_empty() { murl } else { primary.clone() };
            if !primary.is_empty() && primary.starts_with("http") && seen.insert(primary.clone()) {
                results.push(CoverSearchResult {
                    thumb_url: primary,
                    full_url: full,
                    title,
                });
                if results.len() >= 12 {
                    break;
                }
            }
        }
    }

    results
}

pub async fn search_cover_images(query: &str) -> Result<Vec<CoverSearchResult>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Err("搜索关键词不能为空".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .build()
        .map_err(|e| format!("初始化网络客户端失败: {e}"))?;

    let encoded = percent_encode(trimmed);
    let urls = [
        format!("https://cn.bing.com/images/async?q={encoded}&first=0&count=16&mmasync=1"),
        format!("https://www.bing.com/images/async?q={encoded}&first=0&count=16&mmasync=1"),
    ];

    let mut last_err = String::new();
    for url in urls {
        match client.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => {
                if let Ok(html) = resp.text().await {
                    let parsed = extract_bing_images(&html);
                    if !parsed.is_empty() {
                        return Ok(parsed);
                    }
                }
            }
            Ok(resp) => {
                last_err = format!("HTTP {}", resp.status());
            }
            Err(e) => {
                last_err = e.to_string();
            }
        }
    }

    if last_err.is_empty() {
        Ok(Vec::new())
    } else {
        Err(format!("搜索图片失败: {last_err}"))
    }
}

pub async fn fetch_image_as_data_url(url: &str) -> Result<String, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        return Err("请输入以 http:// 或 https:// 开头的图片链接".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .build()
        .map_err(|e| format!("初始化网络客户端失败: {e}"))?;

    let resp = client
        .get(trimmed)
        .send()
        .await
        .map_err(|e| format!("下载图片失败: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("图片下载失败（HTTP {}）", resp.status()));
    }

    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase();

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("读取图片数据失败: {e}"))?;

    if bytes.is_empty() {
        return Err("下载到的图片为空".to_string());
    }
    if bytes.len() > 8 * 1024 * 1024 {
        return Err("图片超过 8MB 限制，请选择更小的图片".to_string());
    }

    let mime = if content_type.contains("image/png") || bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47])
    {
        "image/png"
    } else if content_type.contains("image/webp")
        || (bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP")
    {
        "image/webp"
    } else if content_type.contains("image/gif") || bytes.starts_with(b"GIF8") {
        "image/gif"
    } else {
        "image/jpeg"
    };

    Ok(format!("data:{};base64,{}", mime, BASE64.encode(&bytes)))
}
