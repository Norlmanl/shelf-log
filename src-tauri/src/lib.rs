mod cover_search;
mod db;
mod metadata_search;
mod models;

use cover_search::CoverSearchResult;
use db::Database;
use metadata_search::{MetadataDetailResult, MetadataSearchCandidate};
use models::{
    AppStatePayload, CreateItemPayload, GroupRecord, RecordItem, UnitRecord, UpdateItemPayload,
};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{Manager, State};

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StorageConfig {
    data_dir: String,
}

struct DbState {
    db: Mutex<Database>,
    config_path: PathBuf,
}

fn read_configured_data_dir(config_path: &Path) -> Option<PathBuf> {
    let raw = fs::read_to_string(config_path).ok()?;
    let cfg: StorageConfig = serde_json::from_str(&raw).ok()?;
    let trimmed = cfg.data_dir.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(PathBuf::from(trimmed))
    }
}

fn write_configured_data_dir(config_path: &Path, dir: &Path) -> Result<(), String> {
    if let Some(parent) = config_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create config dir: {e}"))?;
    }
    let cfg = StorageConfig {
        data_dir: dir.to_string_lossy().to_string(),
    };
    let json = serde_json::to_string_pretty(&cfg).map_err(|e| e.to_string())?;
    fs::write(config_path, json).map_err(|e| format!("Failed to write storage config: {e}"))
}

fn copy_dir_files(src: &Path, dst: &Path) -> Result<(), String> {
    if !src.exists() {
        return Ok(());
    }
    fs::create_dir_all(dst).map_err(|e| format!("Failed to create target subdir: {e}"))?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.is_file() {
            if let Some(name) = path.file_name() {
                let target = dst.join(name);
                if !target.exists() {
                    fs::copy(&path, &target).map_err(|e| format!("Failed to copy cover: {e}"))?;
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn get_data_dir(state: State<DbState>) -> Result<String, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    Ok(db.data_dir().to_string_lossy().to_string())
}

#[tauri::command]
fn open_data_dir(state: State<DbState>) -> Result<(), String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let dir = db.data_dir().to_path_buf();
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开文件夹: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开文件夹: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| format!("无法打开文件夹: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn change_data_dir(state: State<DbState>, parent_dir: String) -> Result<String, String> {
    let trimmed = parent_dir.trim();
    if trimmed.is_empty() {
        return Err("文件夹路径不能为空".to_string());
    }
    let chosen = PathBuf::from(trimmed);
    let already_named = chosen
        .file_name()
        .and_then(|n| n.to_str())
        .map(|n| n.eq_ignore_ascii_case("ShelfLogData") || n.eq_ignore_ascii_case("ShelfLog"))
        .unwrap_or(false);
    let target_dir = if already_named {
        chosen
    } else {
        chosen.join("ShelfLogData")
    };

    fs::create_dir_all(&target_dir).map_err(|e| format!("无法创建目标文件夹: {e}"))?;

    let mut db_guard = state.db.lock().map_err(|e| e.to_string())?;
    let old_dir = db_guard.data_dir().to_path_buf();

    if old_dir != target_dir {
        let old_db_file = old_dir.join("shelflog.db");
        let new_db_file = target_dir.join("shelflog.db");
        if old_db_file.exists() && !new_db_file.exists() {
            fs::copy(&old_db_file, &new_db_file)
                .map_err(|e| format!("迁移数据库失败: {e}"))?;
        }
        copy_dir_files(&old_dir.join("covers"), &target_dir.join("covers"))?;
        let new_db = Database::open(&target_dir)?;
        *db_guard = new_db;
    }

    write_configured_data_dir(&state.config_path, &target_dir)?;
    Ok(target_dir.to_string_lossy().to_string())
}

#[tauri::command]
fn load_state(state: State<DbState>) -> Result<AppStatePayload, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.load_state()
}

#[tauri::command]
fn create_item(state: State<DbState>, payload: CreateItemPayload) -> Result<RecordItem, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.create_item(payload)
}

#[tauri::command]
fn update_item(state: State<DbState>, payload: UpdateItemPayload) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.update_item(payload)
}

#[tauri::command]
fn rename_item(state: State<DbState>, item_id: String, title: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.rename_item(&item_id, &title)
}

#[tauri::command]
fn update_item_note(state: State<DbState>, item_id: String, note: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.update_item_note(&item_id, &note)
}

#[tauri::command]
fn update_serial_status(
    state: State<DbState>,
    item_id: String,
    serial_status: String,
) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.update_serial_status(&item_id, &serial_status)
}

#[tauri::command]
fn toggle_item_hidden(state: State<DbState>, item_id: String, is_hidden: bool) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.toggle_item_hidden(&item_id, is_hidden)
}

#[tauri::command]
fn delete_item(state: State<DbState>, item_id: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.delete_item(&item_id)
}

#[tauri::command]
fn add_group(state: State<DbState>, item_id: String, name: String) -> Result<GroupRecord, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.add_group(&item_id, &name)
}

#[tauri::command]
fn delete_group(state: State<DbState>, group_id: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.delete_group(&group_id)
}

#[tauri::command]
fn batch_delete_groups(
    state: State<DbState>,
    item_id: String,
    group_ids: Vec<String>,
) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.batch_delete_groups(&item_id, &group_ids)
}

#[tauri::command]
fn rename_group(state: State<DbState>, group_id: String, name: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.rename_group(&group_id, &name)
}

#[tauri::command]
fn toggle_group_done(state: State<DbState>, group_id: String, is_done: bool) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.toggle_group_done(&group_id, is_done)
}

#[tauri::command]
fn toggle_item_done(state: State<DbState>, item_id: String, is_done: bool) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.toggle_item_done(&item_id, is_done)
}

#[tauri::command]
fn add_unit(state: State<DbState>, group_id: String, name: String) -> Result<UnitRecord, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.add_unit(&group_id, &name)
}

#[tauri::command]
fn batch_add_units(
    state: State<DbState>,
    group_id: String,
    names: Vec<String>,
) -> Result<Vec<UnitRecord>, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.batch_add_units(&group_id, &names)
}

#[tauri::command]
fn delete_unit(state: State<DbState>, unit_id: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.delete_unit(&unit_id)
}

#[tauri::command]
fn batch_delete_units(state: State<DbState>, unit_ids: Vec<String>) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.batch_delete_units(&unit_ids)
}

#[tauri::command]
fn rename_unit(state: State<DbState>, unit_id: String, name: String) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.rename_unit(&unit_id, &name)
}

#[tauri::command]
fn toggle_unit_done(state: State<DbState>, unit_id: String, is_done: bool) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.toggle_unit_done(&unit_id, is_done)
}

#[tauri::command]
fn add_custom_genre(
    state: State<DbState>,
    category: String,
    name: String,
    is_hidden: Option<bool>,
) -> Result<(), String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.add_genre(&category, &name, is_hidden.unwrap_or(false))
}

#[tauri::command]
fn toggle_genre_hidden(
    state: State<DbState>,
    category: String,
    name: String,
    is_hidden: bool,
) -> Result<AppStatePayload, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.toggle_genre_hidden(&category, &name, is_hidden)
}

#[tauri::command]
fn rename_genre(
    state: State<DbState>,
    category: String,
    old_name: String,
    new_name: String,
) -> Result<AppStatePayload, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.rename_genre(&category, &old_name, &new_name)
}

#[tauri::command]
fn delete_genre(
    state: State<DbState>,
    category: String,
    name: String,
) -> Result<AppStatePayload, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.delete_genre(&category, &name)
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("仅支持打开 http/https 链接".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| format!("无法打开浏览器: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("无法打开浏览器: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("无法打开浏览器: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
async fn search_cover_images(
    query: String,
    engine_id: Option<String>,
    custom_url_template: Option<String>,
    google_api_key: Option<String>,
    google_cx: Option<String>,
) -> Result<Vec<CoverSearchResult>, String> {
    cover_search::search_cover_images(
        &query,
        engine_id.as_deref().unwrap_or("bing_cn"),
        custom_url_template.as_deref(),
        google_api_key.as_deref(),
        google_cx.as_deref(),
    )
    .await
}

#[tauri::command]
async fn fetch_cover_data_url(url: String) -> Result<String, String> {
    cover_search::fetch_image_as_data_url(&url).await
}

#[tauri::command]
async fn search_metadata(
    query: String,
    source: Option<String>,
    category: Option<String>,
    tmdb_api_key: Option<String>,
    bangumi_token: Option<String>,
    allow_nsfw: Option<bool>,
) -> Result<Vec<MetadataSearchCandidate>, String> {
    metadata_search::search_metadata(
        &query,
        source.as_deref().unwrap_or("bangumi"),
        category.as_deref().unwrap_or("media"),
        tmdb_api_key.as_deref(),
        bangumi_token.as_deref(),
        allow_nsfw.unwrap_or(false),
    )
    .await
}

#[tauri::command]
async fn fetch_metadata_detail(
    source: String,
    external_id: String,
    category: Option<String>,
    tmdb_api_key: Option<String>,
    bangumi_token: Option<String>,
) -> Result<MetadataDetailResult, String> {
    metadata_search::fetch_metadata_detail(
        &source,
        &external_id,
        category.as_deref().unwrap_or("media"),
        tmdb_api_key.as_deref(),
        bangumi_token.as_deref(),
    )
    .await
}

#[tauri::command]
fn export_backup_json(
    state: State<DbState>,
    include_hidden: Option<bool>,
) -> Result<String, String> {
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.export_backup_json(include_hidden.unwrap_or(true))
}

#[tauri::command]
fn import_backup_json(
    state: State<DbState>,
    json_str: String,
    mode: Option<String>,
) -> Result<AppStatePayload, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.import_backup_json(&json_str, mode.as_deref().unwrap_or("merge"))
}

#[tauri::command]
fn import_items_batch(
    state: State<DbState>,
    items: Vec<CreateItemPayload>,
    done_counts: Vec<usize>,
    mode: Option<String>,
) -> Result<AppStatePayload, String> {
    let mut db = state.db.lock().map_err(|e| e.to_string())?;
    db.import_items_batch(items, done_counts, mode.as_deref().unwrap_or("merge"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let app_config_dir = app
                .path()
                .app_config_dir()
                .expect("failed to resolve app config dir");
            let config_path = app_config_dir.join("storage_config.json");

            let default_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data dir")
                .join("ShelfLogData");

            let chosen_dir = read_configured_data_dir(&config_path).unwrap_or(default_data_dir);
            let database = Database::open(&chosen_dir).expect("failed to initialize database");

            app.manage(DbState {
                db: Mutex::new(database),
                config_path,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_data_dir,
            open_data_dir,
            change_data_dir,
            load_state,
            create_item,
            update_item,
            rename_item,
            update_item_note,
            update_serial_status,
            toggle_item_hidden,
            delete_item,
            add_group,
            delete_group,
            batch_delete_groups,
            rename_group,
            toggle_group_done,
            toggle_item_done,
            add_unit,
            batch_add_units,
            delete_unit,
            batch_delete_units,
            rename_unit,
            toggle_unit_done,
            add_custom_genre,
            toggle_genre_hidden,
            rename_genre,
            delete_genre,
            open_external_url,
            search_cover_images,
            fetch_cover_data_url,
            search_metadata,
            fetch_metadata_detail,
            export_backup_json,
            import_backup_json,
            import_items_batch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
