use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataSearchCandidate {
    pub source: String,
    pub external_id: String,
    pub title: String,
    pub original_title: String,
    pub year: String,
    pub sub_category: String,
    pub cover_url: String,
    pub summary: String,
    pub episode_hint: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedGroupSpec {
    pub name: String,
    pub units: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataDetailResult {
    pub title: String,
    pub original_title: String,
    pub sub_category: String,
    pub serial_status: String,
    pub duration: String,
    pub summary: String,
    pub genres: Vec<String>,
    pub cover_url: String,
    pub groups: Vec<ImportedGroupSpec>,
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

fn strip_html(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .trim()
        .to_string()
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(14))
        .user_agent("ShelfLog/1.1.2 (https://github.com/Norlmanl/shelf-log)")
        .build()
        .map_err(|e| format!("初始化网络客户端失败: {e}"))
}

async fn get_json(client: &reqwest::Client, url: &str) -> Result<serde_json::Value, String> {
    let resp = client
        .get(url)
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("网络请求失败: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("接口返回 HTTP {}", resp.status()));
    }
    let text = resp
        .text()
        .await
        .map_err(|e| format!("读取响应失败: {e}"))?;
    serde_json::from_str(&text).map_err(|e| format!("解析 JSON 失败: {e}"))
}

// ---------------- Bangumi ----------------

async fn search_bangumi(
    client: &reqwest::Client,
    query: &str,
    category: &str,
) -> Result<Vec<MetadataSearchCandidate>, String> {
    let encoded = percent_encode(query);
    let type_filter = match category {
        "manga" | "novel" => "&type=1",
        _ => "",
    };
    let url = format!(
        "https://api.bgm.tv/search/subject/{encoded}?responseGroup=large&max_results=10{type_filter}"
    );
    let val = get_json(client, &url).await?;
    let mut results = Vec::new();
    if let Some(list) = val.get("list").and_then(|v| v.as_array()) {
        for item in list {
            let id = item.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
            if id == 0 {
                continue;
            }
            let raw_name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
            let cn_name = item
                .get("name_cn")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let title = if !cn_name.is_empty() { cn_name } else { raw_name }.to_string();
            let original_title = if !cn_name.is_empty() && raw_name != cn_name {
                raw_name.to_string()
            } else {
                String::new()
            };
            let air_date = item.get("air_date").and_then(|v| v.as_str()).unwrap_or("");
            let year = air_date.chars().take(4).collect::<String>();
            let subject_type = item.get("type").and_then(|v| v.as_i64()).unwrap_or(2);
            let sub_category = match subject_type {
                2 => "动画".to_string(),
                6 => "电视剧".to_string(),
                _ => String::new(),
            };
            let eps = item
                .get("eps_count")
                .or_else(|| item.get("eps"))
                .and_then(|v| v.as_i64())
                .unwrap_or(0);
            let episode_hint = if subject_type == 1 {
                "书籍/漫画".to_string()
            } else if eps > 0 {
                format!("{eps} 集")
            } else {
                sub_category.clone()
            };
            let cover_url = item
                .get("images")
                .and_then(|im| im.get("large").or_else(|| im.get("common")))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .replace("http://", "https://");
            let summary = item
                .get("summary")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();

            results.push(MetadataSearchCandidate {
                source: "bangumi".to_string(),
                external_id: id.to_string(),
                title,
                original_title,
                year,
                sub_category,
                cover_url,
                summary,
                episode_hint,
            });
        }
    }
    Ok(results)
}

async fn detail_bangumi(
    client: &reqwest::Client,
    id: &str,
    category: &str,
) -> Result<MetadataDetailResult, String> {
    let subj_url = format!("https://api.bgm.tv/v0/subjects/{id}");
    let val = get_json(client, &subj_url).await?;

    let raw_name = val.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
    let cn_name = val
        .get("name_cn")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let title = if !cn_name.is_empty() { cn_name } else { raw_name }.to_string();
    let original_title = if !cn_name.is_empty() && raw_name != cn_name {
        raw_name.to_string()
    } else {
        String::new()
    };

    let subject_type = val.get("type").and_then(|v| v.as_i64()).unwrap_or(2);
    let platform = val.get("platform").and_then(|v| v.as_str()).unwrap_or("");
    let sub_category = if category == "media" {
        if platform.contains("剧场版") || platform.contains("电影") {
            "电影".to_string()
        } else if subject_type == 2 {
            "动画".to_string()
        } else {
            "电视剧".to_string()
        }
    } else {
        String::new()
    };

    let summary = val
        .get("summary")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let cover_url = val
        .get("images")
        .and_then(|im| im.get("large").or_else(|| im.get("common")))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .replace("http://", "https://");

    let mut genres = Vec::new();
    if let Some(tags) = val.get("tags").and_then(|v| v.as_array()) {
        for t in tags.iter().take(12) {
            if let Some(name) = t.get("name").and_then(|v| v.as_str()) {
                let s = name.trim();
                if !s.is_empty() {
                    genres.push(s.to_string());
                }
            }
        }
    }

    // Extract duration or author from infobox if present
    let mut duration = String::new();
    if let Some(infobox) = val.get("infobox").and_then(|v| v.as_array()) {
        for entry in infobox {
            let key = entry.get("key").and_then(|v| v.as_str()).unwrap_or("");
            if matches!(key, "作者" | "片长" | "话数") {
                if let Some(v) = entry.get("value").and_then(|v| v.as_str()) {
                    if !v.trim().is_empty() && duration.is_empty() && key != "话数" {
                        duration = v.trim().to_string();
                    }
                }
            }
        }
    }

    let unit_word = match category {
        "manga" => "话",
        "novel" => "章",
        _ => "集",
    };
    let group_word = match category {
        "manga" | "novel" => "卷",
        _ => "季",
    };

    // Fetch episode list for anime/TV
    let mut units = Vec::new();
    if subject_type != 1 {
        let ep_url = format!("https://api.bgm.tv/v0/episodes?subject_id={id}&type=0&limit=100");
        if let Ok(ep_val) = get_json(client, &ep_url).await {
            if let Some(arr) = ep_val.get("data").and_then(|v| v.as_array()) {
                for (idx, ep) in arr.iter().enumerate() {
                    let sort = ep
                        .get("sort")
                        .and_then(|v| v.as_f64())
                        .map(|n| {
                            if (n.fract()).abs() < 1e-6 {
                                format!("{}", n as i64)
                            } else {
                                format!("{n}")
                            }
                        })
                        .unwrap_or_else(|| format!("{}", idx + 1));
                    let ep_cn = ep.get("name_cn").and_then(|v| v.as_str()).unwrap_or("").trim();
                    let ep_raw = ep.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
                    let ep_title = if !ep_cn.is_empty() { ep_cn } else { ep_raw };
                    if ep_title.is_empty() {
                        units.push(format!("第 {sort} {unit_word}"));
                    } else {
                        units.push(format!("第 {sort} {unit_word} {ep_title}"));
                    }
                }
            }
        }
    }

    let total_eps = val
        .get("total_episodes")
        .or_else(|| val.get("eps"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0) as usize;
    if units.is_empty() && total_eps > 0 && total_eps <= 200 && sub_category != "电影" {
        for i in 1..=total_eps {
            units.push(format!("第 {i} {unit_word}"));
        }
    }

    let volumes = val.get("volumes").and_then(|v| v.as_i64()).unwrap_or(0) as usize;
    let groups = if (category == "manga" || category == "novel") && volumes > 1 && volumes <= 50 {
        (1..=volumes)
            .map(|v| ImportedGroupSpec {
                name: format!("第 {v} {group_word}"),
                units: Vec::new(),
            })
            .collect()
    } else {
        vec![ImportedGroupSpec {
            name: format!("第 1 {group_word}"),
            units,
        }]
    };

    Ok(MetadataDetailResult {
        title,
        original_title,
        sub_category,
        serial_status: String::new(),
        duration,
        summary,
        genres,
        cover_url,
        groups,
    })
}

// ---------------- TVMaze ----------------

async fn search_tvmaze(
    client: &reqwest::Client,
    query: &str,
) -> Result<Vec<MetadataSearchCandidate>, String> {
    let encoded = percent_encode(query);
    let url = format!("https://api.tvmaze.com/search/shows?q={encoded}");
    let val = get_json(client, &url).await?;
    let mut results = Vec::new();
    if let Some(arr) = val.as_array() {
        for entry in arr.iter().take(10) {
            let Some(show) = entry.get("show") else {
                continue;
            };
            let id = show.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
            if id == 0 {
                continue;
            }
            let title = show
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let premiered = show.get("premiered").and_then(|v| v.as_str()).unwrap_or("");
            let year = premiered.chars().take(4).collect::<String>();
            let show_type = show.get("type").and_then(|v| v.as_str()).unwrap_or("");
            let sub_category = if show_type.eq_ignore_ascii_case("Animation") {
                "动画".to_string()
            } else {
                "电视剧".to_string()
            };
            let status = show.get("status").and_then(|v| v.as_str()).unwrap_or("");
            let cover_url = show
                .get("image")
                .and_then(|im| im.get("original").or_else(|| im.get("medium")))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .replace("http://", "https://");
            let summary = strip_html(show.get("summary").and_then(|v| v.as_str()).unwrap_or(""));

            results.push(MetadataSearchCandidate {
                source: "tvmaze".to_string(),
                external_id: id.to_string(),
                title,
                original_title: String::new(),
                year,
                sub_category,
                cover_url,
                summary,
                episode_hint: status.to_string(),
            });
        }
    }
    Ok(results)
}

async fn detail_tvmaze(client: &reqwest::Client, id: &str) -> Result<MetadataDetailResult, String> {
    let url = format!("https://api.tvmaze.com/shows/{id}?embed=episodes");
    let show = get_json(client, &url).await?;

    let title = show
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let show_type = show.get("type").and_then(|v| v.as_str()).unwrap_or("");
    let sub_category = if show_type.eq_ignore_ascii_case("Animation") {
        "动画".to_string()
    } else {
        "电视剧".to_string()
    };
    let status = show.get("status").and_then(|v| v.as_str()).unwrap_or("");
    let serial_status = match status {
        "Running" => "ongoing".to_string(),
        "Ended" => "completed".to_string(),
        _ => String::new(),
    };
    let runtime = show
        .get("averageRuntime")
        .or_else(|| show.get("runtime"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let duration = if runtime > 0 {
        format!("{runtime} 分钟/集")
    } else {
        String::new()
    };
    let summary = strip_html(show.get("summary").and_then(|v| v.as_str()).unwrap_or(""));
    let cover_url = show
        .get("image")
        .and_then(|im| im.get("original").or_else(|| im.get("medium")))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .replace("http://", "https://");
    let genres = show
        .get("genres")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.as_str().map(|s| s.trim().to_string()))
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default();

    let mut seasons_map: BTreeMap<i64, Vec<String>> = BTreeMap::new();
    if let Some(eps) = show
        .get("_embedded")
        .and_then(|e| e.get("episodes"))
        .and_then(|v| v.as_array())
    {
        for ep in eps {
            let s_num = ep.get("season").and_then(|v| v.as_i64()).unwrap_or(1);
            let e_num = ep.get("number").and_then(|v| v.as_i64()).unwrap_or(0);
            let e_name = ep.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
            let label = if e_num > 0 && !e_name.is_empty() {
                format!("第 {e_num} 集 {e_name}")
            } else if e_num > 0 {
                format!("第 {e_num} 集")
            } else {
                e_name.to_string()
            };
            if !label.is_empty() {
                seasons_map.entry(s_num).or_default().push(label);
            }
        }
    }

    let groups: Vec<ImportedGroupSpec> = if seasons_map.is_empty() {
        vec![ImportedGroupSpec {
            name: "第 1 季".to_string(),
            units: Vec::new(),
        }]
    } else {
        seasons_map
            .into_iter()
            .map(|(s, units)| ImportedGroupSpec {
                name: format!("第 {s} 季"),
                units,
            })
            .collect()
    };

    Ok(MetadataDetailResult {
        title,
        original_title: String::new(),
        sub_category,
        serial_status,
        duration,
        summary,
        genres,
        cover_url,
        groups,
    })
}

// ---------------- iTunes ----------------

async fn search_itunes(
    client: &reqwest::Client,
    query: &str,
    category: &str,
) -> Result<Vec<MetadataSearchCandidate>, String> {
    let encoded = percent_encode(query);
    let entity = match category {
        "novel" | "manga" => "ebook",
        _ => "movie,tvSeason",
    };
    let url = format!("https://itunes.apple.com/search?term={encoded}&limit=10&entity={entity}");
    let val = get_json(client, &url).await?;
    let mut results = Vec::new();
    if let Some(arr) = val.get("results").and_then(|v| v.as_array()) {
        for item in arr {
            let id = item
                .get("trackId")
                .or_else(|| item.get("collectionId"))
                .and_then(|v| v.as_i64())
                .unwrap_or(0);
            if id == 0 {
                continue;
            }
            let title = item
                .get("trackName")
                .or_else(|| item.get("collectionName"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let kind = item
                .get("kind")
                .or_else(|| item.get("collectionType"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let sub_category = if category == "media" {
                if kind.contains("movie") {
                    "电影".to_string()
                } else {
                    "电视剧".to_string()
                }
            } else {
                String::new()
            };
            let release = item.get("releaseDate").and_then(|v| v.as_str()).unwrap_or("");
            let year = release.chars().take(4).collect::<String>();
            let cover_url = item
                .get("artworkUrl100")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .replace("100x100bb", "600x600bb");
            let summary = strip_html(
                item.get("longDescription")
                    .or_else(|| item.get("description"))
                    .and_then(|v| v.as_str())
                    .unwrap_or(""),
            );
            let track_count = item.get("trackCount").and_then(|v| v.as_i64()).unwrap_or(0);
            let episode_hint = if kind.contains("movie") {
                "电影".to_string()
            } else if track_count > 0 {
                format!("{track_count} 集")
            } else {
                item.get("artistName")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string()
            };

            results.push(MetadataSearchCandidate {
                source: "itunes".to_string(),
                external_id: id.to_string(),
                title,
                original_title: String::new(),
                year,
                sub_category,
                cover_url,
                summary,
                episode_hint,
            });
        }
    }
    Ok(results)
}

async fn detail_itunes(
    client: &reqwest::Client,
    id: &str,
    category: &str,
) -> Result<MetadataDetailResult, String> {
    let url = format!("https://itunes.apple.com/lookup?id={id}");
    let val = get_json(client, &url).await?;
    let Some(item) = val
        .get("results")
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
    else {
        return Err("未找到该条目详情".to_string());
    };

    let title = item
        .get("trackName")
        .or_else(|| item.get("collectionName"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let kind = item
        .get("kind")
        .or_else(|| item.get("collectionType"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let sub_category = if category == "media" {
        if kind.contains("movie") {
            "电影".to_string()
        } else {
            "电视剧".to_string()
        }
    } else {
        String::new()
    };
    let millis = item.get("trackTimeMillis").and_then(|v| v.as_i64()).unwrap_or(0);
    let artist = item.get("artistName").and_then(|v| v.as_str()).unwrap_or("").trim();
    let duration = if millis > 0 {
        format!("{} 分钟", millis / 60000)
    } else if !artist.is_empty() && category != "media" {
        artist.to_string()
    } else {
        String::new()
    };
    let summary = strip_html(
        item.get("longDescription")
            .or_else(|| item.get("description"))
            .and_then(|v| v.as_str())
            .unwrap_or(""),
    );
    let cover_url = item
        .get("artworkUrl100")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .replace("100x100bb", "600x600bb");

    let mut genres = Vec::new();
    if let Some(g) = item.get("primaryGenreName").and_then(|v| v.as_str()) {
        if !g.trim().is_empty() {
            genres.push(g.trim().to_string());
        }
    }
    if let Some(arr) = item.get("genres").and_then(|v| v.as_array()) {
        for x in arr {
            if let Some(s) = x.as_str() {
                let st = s.trim().to_string();
                if !st.is_empty() && !genres.contains(&st) {
                    genres.push(st);
                }
            }
        }
    }

    let group_word = if category == "media" { "季" } else { "卷" };
    let unit_word = match category {
        "manga" => "话",
        "novel" => "章",
        _ => "集",
    };
    let track_count = item.get("trackCount").and_then(|v| v.as_i64()).unwrap_or(0) as usize;
    let units = if sub_category != "电影" && track_count > 0 && track_count <= 200 {
        (1..=track_count)
            .map(|i| format!("第 {i} {unit_word}"))
            .collect()
    } else {
        Vec::new()
    };

    let serial_status = if sub_category == "电影" {
        "completed".to_string()
    } else {
        String::new()
    };

    Ok(MetadataDetailResult {
        title,
        original_title: String::new(),
        sub_category,
        serial_status,
        duration,
        summary,
        genres,
        cover_url,
        groups: vec![ImportedGroupSpec {
            name: format!("第 1 {group_word}"),
            units,
        }],
    })
}

// ---------------- Open Library ----------------

async fn search_openlibrary(
    client: &reqwest::Client,
    query: &str,
) -> Result<Vec<MetadataSearchCandidate>, String> {
    let encoded = percent_encode(query);
    let url = format!("https://openlibrary.org/search.json?q={encoded}&limit=10");
    let val = get_json(client, &url).await?;
    let mut results = Vec::new();
    if let Some(docs) = val.get("docs").and_then(|v| v.as_array()) {
        for doc in docs {
            let key = doc.get("key").and_then(|v| v.as_str()).unwrap_or("").trim();
            if key.is_empty() {
                continue;
            }
            let title = doc
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let author = doc
                .get("author_name")
                .and_then(|v| v.as_array())
                .and_then(|a| a.first())
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let year = doc
                .get("first_publish_year")
                .and_then(|v| v.as_i64())
                .map(|y| y.to_string())
                .unwrap_or_default();
            let cover_url = doc
                .get("cover_i")
                .and_then(|v| v.as_i64())
                .map(|cid| format!("https://covers.openlibrary.org/b/id/{cid}-L.jpg"))
                .unwrap_or_default();
            let external_id = format!("{key}||{author}||{cover_url}");

            results.push(MetadataSearchCandidate {
                source: "openlibrary".to_string(),
                external_id,
                title,
                original_title: String::new(),
                year,
                sub_category: String::new(),
                cover_url,
                summary: String::new(),
                episode_hint: author,
            });
        }
    }
    Ok(results)
}

async fn detail_openlibrary(
    client: &reqwest::Client,
    packed_id: &str,
) -> Result<MetadataDetailResult, String> {
    let parts: Vec<&str> = packed_id.split("||").collect();
    let work_key = parts.first().copied().unwrap_or("");
    let author = parts.get(1).copied().unwrap_or("").to_string();
    let cover_url = parts.get(2).copied().unwrap_or("").to_string();

    let url = format!("https://openlibrary.org{work_key}.json");
    let val = get_json(client, &url).await?;

    let title = val
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let summary = match val.get("description") {
        Some(serde_json::Value::String(s)) => s.trim().to_string(),
        Some(serde_json::Value::Object(m)) => m
            .get("value")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string(),
        _ => String::new(),
    };
    let genres = val
        .get("subjects")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .take(10)
                .filter_map(|x| x.as_str().map(|s| s.trim().to_string()))
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default();

    Ok(MetadataDetailResult {
        title,
        original_title: String::new(),
        sub_category: String::new(),
        serial_status: String::new(),
        duration: author,
        summary,
        genres,
        cover_url,
        groups: vec![ImportedGroupSpec {
            name: "第 1 卷".to_string(),
            units: Vec::new(),
        }],
    })
}

// ---------------- TMDB (Optional API Key) ----------------

async fn search_tmdb(
    client: &reqwest::Client,
    query: &str,
    api_key: &str,
) -> Result<Vec<MetadataSearchCandidate>, String> {
    if api_key.trim().is_empty() {
        return Err("请先在「设置 → 封面与搜图」填写免费 TMDB API Key，或切换 Bangumi / TVMaze / iTunes".to_string());
    }
    let encoded = percent_encode(query);
    let key_enc = percent_encode(api_key.trim());
    let url = format!(
        "https://api.themoviedb.org/3/search/multi?api_key={key_enc}&language=zh-CN&query={encoded}"
    );
    let val = get_json(client, &url).await?;
    let mut results = Vec::new();
    if let Some(arr) = val.get("results").and_then(|v| v.as_array()) {
        for item in arr.iter().take(10) {
            let media_type = item.get("media_type").and_then(|v| v.as_str()).unwrap_or("");
            if media_type != "movie" && media_type != "tv" {
                continue;
            }
            let id = item.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
            if id == 0 {
                continue;
            }
            let title = item
                .get("title")
                .or_else(|| item.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let orig = item
                .get("original_title")
                .or_else(|| item.get("original_name"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            let original_title = if orig != title { orig } else { String::new() };
            let date = item
                .get("release_date")
                .or_else(|| item.get("first_air_date"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let year = date.chars().take(4).collect::<String>();
            let sub_category = if media_type == "movie" {
                "电影".to_string()
            } else {
                "电视剧".to_string()
            };
            let cover_url = item
                .get("poster_path")
                .and_then(|v| v.as_str())
                .map(|p| format!("https://image.tmdb.org/t/p/w500{p}"))
                .unwrap_or_default();
            let summary = item
                .get("overview")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();

            results.push(MetadataSearchCandidate {
                source: "tmdb".to_string(),
                external_id: format!("{media_type}:{id}"),
                title,
                original_title,
                year,
                sub_category: sub_category.clone(),
                cover_url,
                summary,
                episode_hint: sub_category,
            });
        }
    }
    Ok(results)
}

async fn detail_tmdb(
    client: &reqwest::Client,
    packed_id: &str,
    api_key: &str,
) -> Result<MetadataDetailResult, String> {
    if api_key.trim().is_empty() {
        return Err("缺少 TMDB API Key".to_string());
    }
    let Some((media_type, id)) = packed_id.split_once(':') else {
        return Err("无效的 TMDB ID".to_string());
    };
    let key_enc = percent_encode(api_key.trim());
    let url = format!(
        "https://api.themoviedb.org/3/{media_type}/{id}?api_key={key_enc}&language=zh-CN"
    );
    let val = get_json(client, &url).await?;

    let title = val
        .get("title")
        .or_else(|| val.get("name"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let orig = val
        .get("original_title")
        .or_else(|| val.get("original_name"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let original_title = if orig != title { orig } else { String::new() };
    let genres: Vec<String> = val
        .get("genres")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|g| g.get("name").and_then(|v| v.as_str()).map(|s| s.trim().to_string()))
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default();

    let is_anim = genres.iter().any(|g| g == "动画" || g.eq_ignore_ascii_case("Animation"));
    let sub_category = if media_type == "movie" {
        if is_anim { "动画".to_string() } else { "电影".to_string() }
    } else if is_anim {
        "动画".to_string()
    } else {
        "电视剧".to_string()
    };

    let status = val.get("status").and_then(|v| v.as_str()).unwrap_or("");
    let serial_status = match status {
        "Returning Series" | "In Production" => "ongoing".to_string(),
        "Ended" | "Released" => "completed".to_string(),
        "Canceled" => "dropped".to_string(),
        _ => String::new(),
    };

    let runtime = val
        .get("runtime")
        .and_then(|v| v.as_i64())
        .or_else(|| {
            val.get("episode_run_time")
                .and_then(|v| v.as_array())
                .and_then(|a| a.first())
                .and_then(|v| v.as_i64())
        })
        .unwrap_or(0);
    let duration = if runtime > 0 {
        if media_type == "movie" {
            format!("{runtime} 分钟")
        } else {
            format!("{runtime} 分钟/集")
        }
    } else {
        String::new()
    };

    let summary = val
        .get("overview")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let cover_url = val
        .get("poster_path")
        .and_then(|v| v.as_str())
        .map(|p| format!("https://image.tmdb.org/t/p/w500{p}"))
        .unwrap_or_default();

    let mut groups = Vec::new();
    if media_type == "tv" {
        if let Some(seasons) = val.get("seasons").and_then(|v| v.as_array()) {
            for s in seasons {
                let s_num = s.get("season_number").and_then(|v| v.as_i64()).unwrap_or(0);
                if s_num <= 0 {
                    continue;
                }
                let s_name = s
                    .get("name")
                    .and_then(|v| v.as_str())
                    .filter(|n| !n.trim().is_empty())
                    .map(|n| n.trim().to_string())
                    .unwrap_or_else(|| format!("第 {s_num} 季"));
                let ep_count = s.get("episode_count").and_then(|v| v.as_i64()).unwrap_or(0) as usize;
                let mut units = Vec::new();
                // Fetch real Chinese episode names for up to first 4 seasons to stay fast
                if groups.len() < 4 && ep_count > 0 && ep_count <= 100 {
                    let s_url = format!(
                        "https://api.themoviedb.org/3/tv/{id}/season/{s_num}?api_key={key_enc}&language=zh-CN"
                    );
                    if let Ok(sv) = get_json(client, &s_url).await {
                        if let Some(eps) = sv.get("episodes").and_then(|v| v.as_array()) {
                            for ep in eps {
                                let num = ep.get("episode_number").and_then(|v| v.as_i64()).unwrap_or(0);
                                let ename = ep.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
                                if ename.is_empty() || ename == format!("第 {num} 集") {
                                    units.push(format!("第 {num} 集"));
                                } else {
                                    units.push(format!("第 {num} 集 {ename}"));
                                }
                            }
                        }
                    }
                }
                if units.is_empty() && ep_count > 0 && ep_count <= 200 {
                    for i in 1..=ep_count {
                        units.push(format!("第 {i} 集"));
                    }
                }
                groups.push(ImportedGroupSpec { name: s_name, units });
            }
        }
    }

    if groups.is_empty() {
        groups.push(ImportedGroupSpec {
            name: "第 1 季".to_string(),
            units: Vec::new(),
        });
    }

    Ok(MetadataDetailResult {
        title,
        original_title,
        sub_category,
        serial_status,
        duration,
        summary,
        genres,
        cover_url,
        groups,
    })
}

pub async fn search_metadata(
    query: &str,
    source: &str,
    category: &str,
    tmdb_api_key: Option<&str>,
) -> Result<Vec<MetadataSearchCandidate>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Err("请输入作品名称进行搜索".to_string());
    }
    let client = build_client()?;
    match source {
        "tvmaze" => search_tvmaze(&client, trimmed).await,
        "itunes" => search_itunes(&client, trimmed, category).await,
        "openlibrary" => search_openlibrary(&client, trimmed).await,
        "tmdb" => search_tmdb(&client, trimmed, tmdb_api_key.unwrap_or("")).await,
        _ => search_bangumi(&client, trimmed, category).await,
    }
}

pub async fn fetch_metadata_detail(
    source: &str,
    external_id: &str,
    category: &str,
    tmdb_api_key: Option<&str>,
) -> Result<MetadataDetailResult, String> {
    let client = build_client()?;
    match source {
        "tvmaze" => detail_tvmaze(&client, external_id).await,
        "itunes" => detail_itunes(&client, external_id, category).await,
        "openlibrary" => detail_openlibrary(&client, external_id).await,
        "tmdb" => detail_tmdb(&client, external_id, tmdb_api_key.unwrap_or("")).await,
        _ => detail_bangumi(&client, external_id, category).await,
    }
}
