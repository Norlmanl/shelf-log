use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::Serialize;
use std::collections::HashSet;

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
    let mut seen = HashSet::new();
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
                if results.len() >= 15 {
                    break;
                }
            }
        }
    }

    results
}

fn extract_generic_images(body: &str) -> Vec<CoverSearchResult> {
    // First try Bing pattern in case a custom Bing-like URL was provided
    let bing = extract_bing_images(body);
    if !bing.is_empty() {
        return bing;
    }

    let mut results = Vec::new();
    let mut seen = HashSet::new();
    let mut rest = body;

    while let Some(pos) = rest.find("http") {
        let slice = &rest[pos..];
        let end = slice
            .find(|c: char| {
                c == '"'
                    || c == '\''
                    || c == ' '
                    || c == '<'
                    || c == '>'
                    || c == ')'
                    || c == '\\'
                    || c == '\n'
                    || c == '\r'
            })
            .unwrap_or(slice.len());
        let candidate = unescape_html_attr(&slice[..end]);
        rest = &slice[end.max(4)..];

        let lower = candidate.to_lowercase();
        let is_image_url = (lower.starts_with("http://") || lower.starts_with("https://"))
            && (lower.contains(".jpg")
                || lower.contains(".jpeg")
                || lower.contains(".png")
                || lower.contains(".webp"))
            && !lower.contains("favicon")
            && !lower.contains("logo")
            && !lower.contains("sprite");

        if is_image_url && seen.insert(candidate.clone()) {
            results.push(CoverSearchResult {
                thumb_url: candidate.clone(),
                full_url: candidate,
                title: String::new(),
            });
            if results.len() >= 15 {
                break;
            }
        }
    }

    results
}

async fn search_bangumi(client: &reqwest::Client, query: &str) -> Result<Vec<CoverSearchResult>, String> {
    let encoded = percent_encode(query);
    let url = format!(
        "https://api.bgm.tv/search/subject/{encoded}?responseGroup=small&max_results=15"
    );
    let resp = client
        .get(&url)
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("Bangumi 请求失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Bangumi 返回 HTTP {}", resp.status()));
    }
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Bangumi 读取失败: {e}"))?;
    let val: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("Bangumi 解析失败: {e}"))?;
    let mut results = Vec::new();
    if let Some(list) = val.get("list").and_then(|v| v.as_array()) {
        for item in list {
            let title = item
                .get("name_cn")
                .and_then(|v| v.as_str())
                .filter(|s| !s.trim().is_empty())
                .or_else(|| item.get("name").and_then(|v| v.as_str()))
                .unwrap_or("")
                .to_string();
            let images = item.get("images");
            let full = images
                .and_then(|im| im.get("large").or_else(|| im.get("common")))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .replace("http://", "https://");
            let thumb = images
                .and_then(|im| im.get("medium").or_else(|| im.get("common")))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .replace("http://", "https://");
            if !full.is_empty() {
                results.push(CoverSearchResult {
                    thumb_url: if thumb.is_empty() { full.clone() } else { thumb },
                    full_url: full,
                    title,
                });
            }
        }
    }
    Ok(results)
}

async fn search_itunes(client: &reqwest::Client, query: &str) -> Result<Vec<CoverSearchResult>, String> {
    let encoded = percent_encode(query);
    let url = format!(
        "https://itunes.apple.com/search?term={encoded}&limit=15&entity=movie,tvSeason,ebook"
    );
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("iTunes 请求失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("iTunes 返回 HTTP {}", resp.status()));
    }
    let text = resp
        .text()
        .await
        .map_err(|e| format!("iTunes 读取失败: {e}"))?;
    let val: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("iTunes 解析失败: {e}"))?;
    let mut results = Vec::new();
    let mut seen = HashSet::new();
    if let Some(list) = val.get("results").and_then(|v| v.as_array()) {
        for item in list {
            let title = item
                .get("trackName")
                .or_else(|| item.get("collectionName"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let art = item
                .get("artworkUrl100")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if !art.is_empty() {
                let full = art.replace("100x100bb", "600x600bb");
                let thumb = art.replace("100x100bb", "300x300bb");
                if seen.insert(full.clone()) {
                    results.push(CoverSearchResult {
                        thumb_url: thumb,
                        full_url: full,
                        title,
                    });
                }
            }
        }
    }
    Ok(results)
}

async fn search_wikimedia(client: &reqwest::Client, query: &str) -> Result<Vec<CoverSearchResult>, String> {
    let encoded = percent_encode(query);
    let url = format!(
        "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch={encoded}&gsrnamespace=6&gsrlimit=15&prop=imageinfo&iiprop=url&iiurlwidth=400&format=json"
    );
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Wikimedia 请求失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Wikimedia 返回 HTTP {}", resp.status()));
    }
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Wikimedia 读取失败: {e}"))?;
    let val: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("Wikimedia 解析失败: {e}"))?;
    let mut results = Vec::new();
    if let Some(pages) = val
        .get("query")
        .and_then(|q| q.get("pages"))
        .and_then(|p| p.as_object())
    {
        for (_k, page) in pages {
            let title = page
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim_start_matches("File:")
                .to_string();
            if let Some(info) = page
                .get("imageinfo")
                .and_then(|arr| arr.as_array())
                .and_then(|arr| arr.first())
            {
                let full = info.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let thumb = info
                    .get("thumburl")
                    .and_then(|v| v.as_str())
                    .unwrap_or(&full)
                    .to_string();
                let lower = full.to_lowercase();
                if !full.is_empty()
                    && (lower.ends_with(".jpg")
                        || lower.ends_with(".jpeg")
                        || lower.ends_with(".png")
                        || lower.ends_with(".webp"))
                {
                    results.push(CoverSearchResult {
                        thumb_url: thumb,
                        full_url: full,
                        title,
                    });
                }
            }
        }
    }
    Ok(results)
}

async fn search_google_cse(
    client: &reqwest::Client,
    query: &str,
    api_key: &str,
    cx: &str,
) -> Result<Vec<CoverSearchResult>, String> {
    if api_key.trim().is_empty() || cx.trim().is_empty() {
        return Err(
            "请先在「设置 → 封面与搜图」填写 Google API Key 和 CX，或点击「浏览器打开 Google」复制图片后 Ctrl+V 粘贴"
                .to_string(),
        );
    }
    let encoded = percent_encode(query);
    let key_enc = percent_encode(api_key.trim());
    let cx_enc = percent_encode(cx.trim());

    let mut results = Vec::new();
    let mut seen = HashSet::new();

    // Google Custom Search API returns max 10 items per call; fetch 10 + 5 = 15 images
    let pages = [(1, 10), (11, 5)];
    for (start, num) in pages {
        let url = format!(
            "https://www.googleapis.com/customsearch/v1?key={key_enc}&cx={cx_enc}&q={encoded}&searchType=image&num={num}&start={start}"
        );
        let resp = client
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Google API 请求失败: {e}"))?;
        if !resp.status().is_success() {
            let status = resp.status();
            let err_body = resp.text().await.unwrap_or_default();
            if start == 1 {
                return Err(format!(
                    "Google API 返回 HTTP {status}（请检查 Key/CX 或额度）: {}",
                    err_body.chars().take(120).collect::<String>()
                ));
            }
            break;
        }
        let text = resp
            .text()
            .await
            .map_err(|e| format!("Google API 读取失败: {e}"))?;
        let val: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| format!("Google API 解析失败: {e}"))?;
        let Some(items) = val.get("items").and_then(|v| v.as_array()) else {
            break;
        };
        for item in items {
            let full = item
                .get("link")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let thumb = item
                .get("image")
                .and_then(|im| im.get("thumbnailLink"))
                .and_then(|v| v.as_str())
                .unwrap_or(&full)
                .trim()
                .to_string();
            let title = item
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if !full.is_empty() && seen.insert(full.clone()) {
                results.push(CoverSearchResult {
                    thumb_url: if thumb.is_empty() { full.clone() } else { thumb },
                    full_url: full,
                    title,
                });
                if results.len() >= 15 {
                    return Ok(results);
                }
            }
        }
        if items.len() < num {
            break;
        }
    }
    Ok(results)
}

pub async fn search_cover_images(
    query: &str,
    engine_id: &str,
    custom_url_template: Option<&str>,
    google_api_key: Option<&str>,
    google_cx: Option<&str>,
) -> Result<Vec<CoverSearchResult>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Err("搜索关键词不能为空".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("ShelfLog/1.1.1 (https://github.com/Norlmanl/shelf-log) Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36")
        .build()
        .map_err(|e| format!("初始化网络客户端失败: {e}"))?;

    match engine_id {
        "google_cse" => {
            search_google_cse(
                &client,
                trimmed,
                google_api_key.unwrap_or(""),
                google_cx.unwrap_or(""),
            )
            .await
        }
        "bangumi" => search_bangumi(&client, trimmed).await,
        "itunes" => search_itunes(&client, trimmed).await,
        "wikimedia" => search_wikimedia(&client, trimmed).await,
        "bing_global" => {
            let encoded = percent_encode(trimmed);
            let url = format!("https://www.bing.com/images/async?q={encoded}&first=0&count=20&mmasync=1");
            let resp = client.get(&url).send().await.map_err(|e| format!("Bing 国际请求失败: {e}"))?;
            let html = resp.text().await.map_err(|e| e.to_string())?;
            Ok(extract_bing_images(&html))
        }
        "bing_cn" => {
            let encoded = percent_encode(trimmed);
            let url = format!("https://cn.bing.com/images/async?q={encoded}&first=0&count=20&mmasync=1");
            let resp = client.get(&url).send().await.map_err(|e| format!("Bing 国内请求失败: {e}"))?;
            let html = resp.text().await.map_err(|e| e.to_string())?;
            Ok(extract_bing_images(&html))
        }
        _ => {
            let Some(tpl) = custom_url_template.map(|s| s.trim()).filter(|s| !s.is_empty()) else {
                return Err("未找到自定义搜索引擎模板".to_string());
            };
            let encoded = percent_encode(trimmed);
            let url = if tpl.contains("{query}") {
                tpl.replace("{query}", &encoded)
            } else {
                format!("{tpl}{encoded}")
            };
            let resp = client
                .get(&url)
                .send()
                .await
                .map_err(|e| format!("自定义引擎请求失败: {e}"))?;
            if !resp.status().is_success() {
                return Err(format!("自定义引擎返回 HTTP {}", resp.status()));
            }
            let body = resp.text().await.map_err(|e| e.to_string())?;
            Ok(extract_generic_images(&body))
        }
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
