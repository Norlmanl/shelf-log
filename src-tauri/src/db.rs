use crate::models::{
    AppStatePayload, BackupPayload, CreateItemPayload, GenreItem, GroupRecord, RecordItem,
    UnitRecord, UpdateItemPayload,
};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use rusqlite::{params, Connection};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

pub struct Database {
    conn: Connection,
    data_dir: PathBuf,
    covers_dir: PathBuf,
}

const DEFAULT_GENRES: &[(&str, &[&str])] = &[
    (
        "media",
        &[
            "悬疑", "动作", "科幻", "奇幻", "剧情", "喜剧", "爱情", "犯罪", "治愈", "惊悚", "历史",
            "纪录片",
        ],
    ),
    (
        "manga",
        &["热血", "悬疑", "奇幻", "日常", "恋爱", "科幻", "搞笑", "治愈"],
    ),
    (
        "novel",
        &["悬疑", "科幻", "奇幻", "武侠", "历史", "都市", "言情", "推理"],
    ),
    (
        "study",
        &["数学", "物理", "化学", "计算机", "英语", "经济", "真题", "错题本"],
    ),
];

fn now_ts() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

impl Database {
    pub fn open(app_data_dir: &Path) -> Result<Self, String> {
        fs::create_dir_all(app_data_dir).map_err(|e| format!("Failed to create data dir: {e}"))?;
        let covers_dir = app_data_dir.join("covers");
        fs::create_dir_all(&covers_dir).map_err(|e| format!("Failed to create covers dir: {e}"))?;

        let db_path = app_data_dir.join("shelflog.db");
        let conn = Connection::open(&db_path).map_err(|e| format!("Failed to open DB: {e}"))?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")
            .map_err(|e| format!("Failed to enable foreign keys: {e}"))?;

        let db = Self {
            conn,
            data_dir: app_data_dir.to_path_buf(),
            covers_dir,
        };
        db.migrate()?;
        Ok(db)
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    fn migrate(&self) -> Result<(), String> {
        self.conn
            .execute_batch(
                "
                CREATE TABLE IF NOT EXISTS items (
                    id TEXT PRIMARY KEY,
                    category TEXT NOT NULL,
                    sub_category TEXT NOT NULL DEFAULT '',
                    title TEXT NOT NULL,
                    duration TEXT NOT NULL DEFAULT '',
                    note TEXT NOT NULL DEFAULT '',
                    serial_status TEXT NOT NULL DEFAULT '',
                    is_hidden INTEGER NOT NULL DEFAULT 0,
                    genres_json TEXT NOT NULL DEFAULT '[]',
                    cover_file TEXT NOT NULL DEFAULT '',
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS groups (
                    id TEXT PRIMARY KEY,
                    item_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    is_done INTEGER NOT NULL DEFAULT 0,
                    sort_order INTEGER NOT NULL,
                    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS units (
                    id TEXT PRIMARY KEY,
                    group_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    is_done INTEGER NOT NULL DEFAULT 0,
                    sort_order INTEGER NOT NULL,
                    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS custom_genres (
                    category TEXT NOT NULL,
                    name TEXT NOT NULL,
                    PRIMARY KEY (category, name)
                );

                CREATE TABLE IF NOT EXISTS genres (
                    category TEXT NOT NULL,
                    name TEXT NOT NULL,
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    is_hidden INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (category, name)
                );

                CREATE TABLE IF NOT EXISTS app_meta (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_groups_item ON groups(item_id, sort_order);
                CREATE INDEX IF NOT EXISTS idx_units_group ON units(group_id, sort_order);
                ",
            )
            .map_err(|e| format!("Migration failed: {e}"))?;

        // Column migrations for existing DBs
        let mut stmt = self
            .conn
            .prepare("PRAGMA table_info(items)")
            .map_err(|e| e.to_string())?;
        let cols: Vec<String> = stmt
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        if !cols.iter().any(|c| c == "note") {
            self.conn
                .execute("ALTER TABLE items ADD COLUMN note TEXT NOT NULL DEFAULT ''", [])
                .map_err(|e| format!("Failed to add note column: {e}"))?;
        }
        if !cols.iter().any(|c| c == "serial_status") {
            self.conn
                .execute(
                    "ALTER TABLE items ADD COLUMN serial_status TEXT NOT NULL DEFAULT ''",
                    [],
                )
                .map_err(|e| format!("Failed to add serial_status column: {e}"))?;
        }
        if !cols.iter().any(|c| c == "is_hidden") {
            self.conn
                .execute(
                    "ALTER TABLE items ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0",
                    [],
                )
                .map_err(|e| format!("Failed to add is_hidden column: {e}"))?;
        }

        // v1.0.3 migration: convert legacy category='hidden' items to category='media', is_hidden=1
        self.conn
            .execute(
                "UPDATE items SET category = 'media', is_hidden = 1 WHERE category = 'hidden'",
                [],
            )
            .map_err(|e| format!("Failed to migrate hidden items: {e}"))?;

        // v1.1.0 migration: add is_hidden column to genres table if missing
        let mut g_info = self
            .conn
            .prepare("PRAGMA table_info(genres)")
            .map_err(|e| e.to_string())?;
        let g_cols: Vec<String> = g_info
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        if !g_cols.iter().any(|c| c == "is_hidden") {
            self.conn
                .execute(
                    "ALTER TABLE genres ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0",
                    [],
                )
                .map_err(|e| format!("Failed to add is_hidden to genres: {e}"))?;
        }

        // Seed managed genres table once (presets + legacy custom_genres)
        let seeded: Option<String> = self
            .conn
            .query_row(
                "SELECT value FROM app_meta WHERE key = 'genres_seeded_v103'",
                [],
                |row| row.get(0),
            )
            .ok();

        if seeded.is_none() {
            for (cat, list) in DEFAULT_GENRES {
                for (idx, name) in list.iter().enumerate() {
                    let _ = self.conn.execute(
                        "INSERT OR IGNORE INTO genres (category, name, sort_order) VALUES (?1, ?2, ?3)",
                        params![cat, name, (idx as i64) + 1],
                    );
                }
            }

            // Copy legacy custom_genres into genres
            let mut cg_stmt = self
                .conn
                .prepare("SELECT category, name FROM custom_genres ORDER BY rowid ASC")
                .map_err(|e| e.to_string())?;
            let legacy: Vec<(String, String)> = cg_stmt
                .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?;
            for (cat, name) in legacy {
                let target_cat = if cat == "hidden" { "media" } else { cat.as_str() };
                let _ = self.conn.execute(
                    "INSERT OR IGNORE INTO genres (category, name, sort_order) VALUES (?1, ?2, 100)",
                    params![target_cat, name],
                );
            }

            self.conn
                .execute(
                    "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('genres_seeded_v103', '1')",
                    [],
                )
                .map_err(|e| e.to_string())?;
        }

        Ok(())
    }

    fn save_cover_data_url(&self, data_url: &str) -> Result<String, String> {
        let trimmed = data_url.trim();
        if trimmed.is_empty() {
            return Ok(String::new());
        }
        let Some((header, b64)) = trimmed.split_once(',') else {
            return Err("Invalid cover data URL".to_string());
        };
        let ext = if header.contains("image/png") {
            "png"
        } else if header.contains("image/webp") {
            "webp"
        } else if header.contains("image/gif") {
            "gif"
        } else {
            "jpg"
        };
        let bytes = BASE64
            .decode(b64)
            .map_err(|e| format!("Invalid base64 cover: {e}"))?;
        let filename = format!("{}.{}", Uuid::new_v4(), ext);
        let full_path = self.covers_dir.join(&filename);
        fs::write(&full_path, bytes).map_err(|e| format!("Failed to write cover file: {e}"))?;
        Ok(filename)
    }

    fn read_cover_data_url(&self, filename: &str) -> String {
        if filename.trim().is_empty() {
            return String::new();
        }
        let full_path = self.covers_dir.join(filename);
        let Ok(bytes) = fs::read(&full_path) else {
            return String::new();
        };
        let mime = match full_path.extension().and_then(|e| e.to_str()) {
            Some("png") => "image/png",
            Some("webp") => "image/webp",
            Some("gif") => "image/gif",
            _ => "image/jpeg",
        };
        format!("data:{};base64,{}", mime, BASE64.encode(bytes))
    }

    fn delete_cover_file(&self, filename: &str) {
        if !filename.trim().is_empty() {
            let _ = fs::remove_file(self.covers_dir.join(filename));
        }
    }

    pub fn load_state(&self) -> Result<AppStatePayload, String> {
        let mut items_stmt = self
            .conn
            .prepare(
                "SELECT id, category, sub_category, title, duration, note, serial_status, is_hidden, genres_json, cover_file, created_at, updated_at
                 FROM items ORDER BY created_at DESC",
            )
            .map_err(|e| e.to_string())?;

        let raw_items: Vec<(
            String,
            String,
            String,
            String,
            String,
            String,
            String,
            i64,
            String,
            String,
            i64,
            i64,
        )> = items_stmt
            .query_map([], |row| {
                Ok((
                    row.get(0)?,
                    row.get(1)?,
                    row.get(2)?,
                    row.get(3)?,
                    row.get(4)?,
                    row.get(5)?,
                    row.get(6)?,
                    row.get(7)?,
                    row.get(8)?,
                    row.get(9)?,
                    row.get(10)?,
                    row.get(11)?,
                ))
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;

        let mut units_by_group: HashMap<String, Vec<UnitRecord>> = HashMap::new();
        {
            let mut u_stmt = self
                .conn
                .prepare(
                    "SELECT id, group_id, name, is_done, sort_order FROM units ORDER BY sort_order ASC",
                )
                .map_err(|e| e.to_string())?;
            let rows = u_stmt
                .query_map([], |row| {
                    Ok(UnitRecord {
                        id: row.get(0)?,
                        group_id: row.get(1)?,
                        name: row.get(2)?,
                        is_done: row.get::<_, i64>(3)? != 0,
                        sort_order: row.get(4)?,
                    })
                })
                .map_err(|e| e.to_string())?;
            for r in rows {
                let u = r.map_err(|e| e.to_string())?;
                units_by_group.entry(u.group_id.clone()).or_default().push(u);
            }
        }

        let mut groups_by_item: HashMap<String, Vec<GroupRecord>> = HashMap::new();
        {
            let mut g_stmt = self
                .conn
                .prepare(
                    "SELECT id, item_id, name, is_done, sort_order FROM groups ORDER BY sort_order ASC",
                )
                .map_err(|e| e.to_string())?;
            let rows = g_stmt
                .query_map([], |row| {
                    let id: String = row.get(0)?;
                    let units = units_by_group.remove(&id).unwrap_or_default();
                    Ok(GroupRecord {
                        id,
                        item_id: row.get(1)?,
                        name: row.get(2)?,
                        is_done: row.get::<_, i64>(3)? != 0,
                        sort_order: row.get(4)?,
                        units,
                    })
                })
                .map_err(|e| e.to_string())?;
            for r in rows {
                let g = r.map_err(|e| e.to_string())?;
                groups_by_item.entry(g.item_id.clone()).or_default().push(g);
            }
        }

        let mut items = Vec::with_capacity(raw_items.len());
        for (
            id,
            category,
            sub_category,
            title,
            duration,
            note,
            serial_status,
            is_hidden,
            genres_json,
            cover_file,
            created_at,
            updated_at,
        ) in raw_items
        {
            let genres: Vec<String> = serde_json::from_str(&genres_json).unwrap_or_default();
            let cover_data_url = self.read_cover_data_url(&cover_file);
            let groups = groups_by_item.remove(&id).unwrap_or_default();
            items.push(RecordItem {
                id,
                category,
                sub_category,
                title,
                duration,
                note,
                serial_status,
                is_hidden: is_hidden != 0,
                genres,
                cover_data_url,
                created_at,
                updated_at,
                groups,
            });
        }

        let mut genres_by_category: HashMap<String, Vec<GenreItem>> = HashMap::new();
        {
            let mut g_stmt = self
                .conn
                .prepare("SELECT category, name, is_hidden FROM genres ORDER BY sort_order ASC, rowid ASC")
                .map_err(|e| e.to_string())?;
            let rows = g_stmt
                .query_map([], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        GenreItem {
                            name: row.get(1)?,
                            is_hidden: row.get::<_, i64>(2)? != 0,
                        },
                    ))
                })
                .map_err(|e| e.to_string())?;
            for r in rows {
                let (cat, item) = r.map_err(|e| e.to_string())?;
                genres_by_category.entry(cat).or_default().push(item);
            }
        }

        Ok(AppStatePayload {
            items,
            genres_by_category,
        })
    }

    pub fn create_item(&mut self, payload: CreateItemPayload) -> Result<RecordItem, String> {
        if payload.title.trim().is_empty() {
            return Err("Title cannot be empty".to_string());
        }
        if payload.groups.is_empty() {
            return Err("At least one season/group is required".to_string());
        }

        let item_id = Uuid::new_v4().to_string();
        let ts = now_ts();
        let cover_file = self.save_cover_data_url(&payload.cover_data_url)?;
        let genres_json = serde_json::to_string(&payload.genres).map_err(|e| e.to_string())?;
        let hidden_flag: i64 = if payload.is_hidden { 1 } else { 0 };

        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "INSERT INTO items (id, category, sub_category, title, duration, note, serial_status, is_hidden, genres_json, cover_file, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                item_id,
                payload.category,
                payload.sub_category,
                payload.title.trim(),
                payload.duration.trim(),
                payload.note.trim(),
                payload.serial_status.trim(),
                hidden_flag,
                genres_json,
                cover_file,
                ts,
                ts
            ],
        )
        .map_err(|e| e.to_string())?;

        let mut created_groups = Vec::new();
        for (g_idx, g_in) in payload.groups.iter().enumerate() {
            let group_id = Uuid::new_v4().to_string();
            let g_order = (g_idx as i64) + 1;
            tx.execute(
                "INSERT INTO groups (id, item_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, 0, ?4)",
                params![group_id, item_id, g_in.name.trim(), g_order],
            )
            .map_err(|e| e.to_string())?;

            let mut created_units = Vec::new();
            for (u_idx, u_name) in g_in.units.iter().enumerate() {
                let unit_id = Uuid::new_v4().to_string();
                let u_order = (u_idx as i64) + 1;
                tx.execute(
                    "INSERT INTO units (id, group_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, 0, ?4)",
                    params![unit_id, group_id, u_name.trim(), u_order],
                )
                .map_err(|e| e.to_string())?;
                created_units.push(UnitRecord {
                    id: unit_id,
                    group_id: group_id.clone(),
                    name: u_name.trim().to_string(),
                    is_done: false,
                    sort_order: u_order,
                });
            }

            created_groups.push(GroupRecord {
                id: group_id,
                item_id: item_id.clone(),
                name: g_in.name.trim().to_string(),
                is_done: false,
                sort_order: g_order,
                units: created_units,
            });
        }

        tx.commit().map_err(|e| e.to_string())?;

        Ok(RecordItem {
            id: item_id,
            category: payload.category,
            sub_category: payload.sub_category,
            title: payload.title.trim().to_string(),
            duration: payload.duration.trim().to_string(),
            note: payload.note.trim().to_string(),
            serial_status: payload.serial_status.trim().to_string(),
            is_hidden: payload.is_hidden,
            genres: payload.genres,
            cover_data_url: payload.cover_data_url,
            created_at: ts,
            updated_at: ts,
            groups: created_groups,
        })
    }

    pub fn update_item(&mut self, payload: UpdateItemPayload) -> Result<(), String> {
        if payload.title.trim().is_empty() {
            return Err("Title cannot be empty".to_string());
        }
        let ts = now_ts();
        let genres_json = serde_json::to_string(&payload.genres).map_err(|e| e.to_string())?;
        let hidden_flag: i64 = if payload.is_hidden { 1 } else { 0 };

        let old_cover: String = self
            .conn
            .query_row(
                "SELECT cover_file FROM items WHERE id = ?1",
                params![payload.id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Item not found: {e}"))?;

        let new_cover_file = match payload.cover_data_url {
            None => old_cover.clone(),
            Some(ref data_url) if data_url.trim().is_empty() => {
                self.delete_cover_file(&old_cover);
                String::new()
            }
            Some(ref data_url) => {
                let saved = self.save_cover_data_url(data_url)?;
                self.delete_cover_file(&old_cover);
                saved
            }
        };

        self.conn
            .execute(
                "UPDATE items SET category = ?1, sub_category = ?2, title = ?3, duration = ?4, note = ?5, serial_status = ?6, is_hidden = ?7, genres_json = ?8, cover_file = ?9, updated_at = ?10 WHERE id = ?11",
                params![
                    payload.category,
                    payload.sub_category,
                    payload.title.trim(),
                    payload.duration.trim(),
                    payload.note.trim(),
                    payload.serial_status.trim(),
                    hidden_flag,
                    genres_json,
                    new_cover_file,
                    ts,
                    payload.id
                ],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn rename_item(&mut self, item_id: &str, title: &str) -> Result<(), String> {
        if title.trim().is_empty() {
            return Err("Title cannot be empty".to_string());
        }
        let ts = now_ts();
        self.conn
            .execute(
                "UPDATE items SET title = ?1, updated_at = ?2 WHERE id = ?3",
                params![title.trim(), ts, item_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_item_note(&mut self, item_id: &str, note: &str) -> Result<(), String> {
        let ts = now_ts();
        self.conn
            .execute(
                "UPDATE items SET note = ?1, updated_at = ?2 WHERE id = ?3",
                params![note.trim(), ts, item_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn update_serial_status(&mut self, item_id: &str, serial_status: &str) -> Result<(), String> {
        let ts = now_ts();
        self.conn
            .execute(
                "UPDATE items SET serial_status = ?1, updated_at = ?2 WHERE id = ?3",
                params![serial_status.trim(), ts, item_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn toggle_item_hidden(&mut self, item_id: &str, is_hidden: bool) -> Result<(), String> {
        let ts = now_ts();
        self.conn
            .execute(
                "UPDATE items SET is_hidden = ?1, updated_at = ?2 WHERE id = ?3",
                params![if is_hidden { 1 } else { 0 }, ts, item_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_item(&mut self, item_id: &str) -> Result<(), String> {
        if let Ok(cover_file) = self.conn.query_row::<String, _, _>(
            "SELECT cover_file FROM items WHERE id = ?1",
            params![item_id],
            |row| row.get(0),
        ) {
            self.delete_cover_file(&cover_file);
        }
        self.conn
            .execute("DELETE FROM items WHERE id = ?1", params![item_id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_group(&mut self, item_id: &str, name: &str) -> Result<GroupRecord, String> {
        let next_order: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM groups WHERE item_id = ?1",
                params![item_id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        let id = Uuid::new_v4().to_string();
        self.conn
            .execute(
                "INSERT INTO groups (id, item_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, 0, ?4)",
                params![id, item_id, name.trim(), next_order],
            )
            .map_err(|e| e.to_string())?;
        Ok(GroupRecord {
            id,
            item_id: item_id.to_string(),
            name: name.trim().to_string(),
            is_done: false,
            sort_order: next_order,
            units: Vec::new(),
        })
    }

    pub fn delete_group(&mut self, group_id: &str) -> Result<(), String> {
        let item_id: String = self
            .conn
            .query_row(
                "SELECT item_id FROM groups WHERE id = ?1",
                params![group_id],
                |row| row.get(0),
            )
            .map_err(|e| format!("Group not found: {e}"))?;
        let count: i64 = self
            .conn
            .query_row(
                "SELECT COUNT(*) FROM groups WHERE item_id = ?1",
                params![item_id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        if count <= 1 {
            return Err("At least one season/group must remain".to_string());
        }
        self.conn
            .execute("DELETE FROM groups WHERE id = ?1", params![group_id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn batch_delete_groups(&mut self, item_id: &str, group_ids: &[String]) -> Result<(), String> {
        if group_ids.is_empty() {
            return Ok(());
        }
        let total: i64 = self
            .conn
            .query_row(
                "SELECT COUNT(*) FROM groups WHERE item_id = ?1",
                params![item_id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        if (group_ids.len() as i64) >= total {
            return Err("至少需要保留 1 个分组".to_string());
        }
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        for gid in group_ids {
            tx.execute(
                "DELETE FROM groups WHERE id = ?1 AND item_id = ?2",
                params![gid, item_id],
            )
            .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn rename_group(&mut self, group_id: &str, name: &str) -> Result<(), String> {
        if name.trim().is_empty() {
            return Err("Name cannot be empty".to_string());
        }
        self.conn
            .execute(
                "UPDATE groups SET name = ?1 WHERE id = ?2",
                params![name.trim(), group_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn toggle_group_done(&mut self, group_id: &str, is_done: bool) -> Result<(), String> {
        let flag: i64 = if is_done { 1 } else { 0 };
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE groups SET is_done = ?1 WHERE id = ?2",
            params![flag, group_id],
        )
        .map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE units SET is_done = ?1 WHERE group_id = ?2",
            params![flag, group_id],
        )
        .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn toggle_item_done(&mut self, item_id: &str, is_done: bool) -> Result<(), String> {
        let flag: i64 = if is_done { 1 } else { 0 };
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE groups SET is_done = ?1 WHERE item_id = ?2",
            params![flag, item_id],
        )
        .map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE units SET is_done = ?1 WHERE group_id IN (SELECT id FROM groups WHERE item_id = ?2)",
            params![flag, item_id],
        )
        .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_unit(&mut self, group_id: &str, name: &str) -> Result<UnitRecord, String> {
        let next_order: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM units WHERE group_id = ?1",
                params![group_id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;
        let id = Uuid::new_v4().to_string();
        self.conn
            .execute(
                "INSERT INTO units (id, group_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, 0, ?4)",
                params![id, group_id, name.trim(), next_order],
            )
            .map_err(|e| e.to_string())?;
        Ok(UnitRecord {
            id,
            group_id: group_id.to_string(),
            name: name.trim().to_string(),
            is_done: false,
            sort_order: next_order,
        })
    }

    pub fn batch_add_units(&mut self, group_id: &str, names: &[String]) -> Result<Vec<UnitRecord>, String> {
        if names.is_empty() {
            return Ok(Vec::new());
        }
        let start_order: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM units WHERE group_id = ?1",
                params![group_id],
                |row| row.get(0),
            )
            .map_err(|e| e.to_string())?;

        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        let mut created = Vec::with_capacity(names.len());
        for (idx, name) in names.iter().enumerate() {
            let id = Uuid::new_v4().to_string();
            let order = start_order + (idx as i64);
            tx.execute(
                "INSERT INTO units (id, group_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, 0, ?4)",
                params![id, group_id, name.trim(), order],
            )
            .map_err(|e| e.to_string())?;
            created.push(UnitRecord {
                id,
                group_id: group_id.to_string(),
                name: name.trim().to_string(),
                is_done: false,
                sort_order: order,
            });
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(created)
    }

    pub fn delete_unit(&mut self, unit_id: &str) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM units WHERE id = ?1", params![unit_id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn batch_delete_units(&mut self, unit_ids: &[String]) -> Result<(), String> {
        if unit_ids.is_empty() {
            return Ok(());
        }
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        for uid in unit_ids {
            tx.execute("DELETE FROM units WHERE id = ?1", params![uid])
                .map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn rename_unit(&mut self, unit_id: &str, name: &str) -> Result<(), String> {
        if name.trim().is_empty() {
            return Err("Name cannot be empty".to_string());
        }
        self.conn
            .execute(
                "UPDATE units SET name = ?1 WHERE id = ?2",
                params![name.trim(), unit_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn toggle_unit_done(&mut self, unit_id: &str, is_done: bool) -> Result<(), String> {
        let flag: i64 = if is_done { 1 } else { 0 };
        self.conn
            .execute(
                "UPDATE units SET is_done = ?1 WHERE id = ?2",
                params![flag, unit_id],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn add_genre(&mut self, category: &str, name: &str, is_hidden: bool) -> Result<(), String> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err("题材名不能为空".to_string());
        }
        let next_order: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM genres WHERE category = ?1",
                params![category],
                |row| row.get(0),
            )
            .unwrap_or(1);
        self.conn
            .execute(
                "INSERT OR IGNORE INTO genres (category, name, sort_order, is_hidden) VALUES (?1, ?2, ?3, ?4)",
                params![category, trimmed, next_order, if is_hidden { 1 } else { 0 }],
            )
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn toggle_genre_hidden(
        &mut self,
        category: &str,
        name: &str,
        is_hidden: bool,
    ) -> Result<AppStatePayload, String> {
        self.conn
            .execute(
                "UPDATE genres SET is_hidden = ?1 WHERE category = ?2 AND name = ?3",
                params![if is_hidden { 1 } else { 0 }, category, name.trim()],
            )
            .map_err(|e| e.to_string())?;
        self.load_state()
    }

    pub fn rename_genre(
        &mut self,
        category: &str,
        old_name: &str,
        new_name: &str,
    ) -> Result<AppStatePayload, String> {
        let old_trimmed = old_name.trim();
        let new_trimmed = new_name.trim();
        if new_trimmed.is_empty() {
            return Err("新题材名不能为空".to_string());
        }
        if old_trimmed == new_trimmed {
            return self.load_state();
        }

        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        let exists: bool = tx
            .query_row(
                "SELECT COUNT(*) FROM genres WHERE category = ?1 AND name = ?2",
                params![category, new_trimmed],
                |row| row.get::<_, i64>(0),
            )
            .unwrap_or(0)
            > 0;

        if exists {
            // Merge into existing target genre
            tx.execute(
                "DELETE FROM genres WHERE category = ?1 AND name = ?2",
                params![category, old_trimmed],
            )
            .map_err(|e| e.to_string())?;
        } else {
            tx.execute(
                "UPDATE genres SET name = ?1 WHERE category = ?2 AND name = ?3",
                params![new_trimmed, category, old_trimmed],
            )
            .map_err(|e| e.to_string())?;
        }

        // Sync across all items in this category
        let rows: Vec<(String, String)> = {
            let mut stmt = tx
                .prepare("SELECT id, genres_json FROM items WHERE category = ?1")
                .map_err(|e| e.to_string())?;
            let collected = stmt
                .query_map(params![category], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?;
            collected
        };

        for (id, g_json) in rows {
            let mut list: Vec<String> = serde_json::from_str(&g_json).unwrap_or_default();
            if list.iter().any(|g| g == old_trimmed) {
                let mut updated: Vec<String> = Vec::with_capacity(list.len());
                for g in list.drain(..) {
                    let mapped = if g == old_trimmed {
                        new_trimmed.to_string()
                    } else {
                        g
                    };
                    if !updated.contains(&mapped) {
                        updated.push(mapped);
                    }
                }
                let new_json = serde_json::to_string(&updated).map_err(|e| e.to_string())?;
                tx.execute(
                    "UPDATE items SET genres_json = ?1 WHERE id = ?2",
                    params![new_json, id],
                )
                .map_err(|e| e.to_string())?;
            }
        }

        tx.commit().map_err(|e| e.to_string())?;
        self.load_state()
    }

    pub fn delete_genre(&mut self, category: &str, name: &str) -> Result<AppStatePayload, String> {
        let trimmed = name.trim();
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        tx.execute(
            "DELETE FROM genres WHERE category = ?1 AND name = ?2",
            params![category, trimmed],
        )
        .map_err(|e| e.to_string())?;

        // Sync removal across all items in this category
        let rows: Vec<(String, String)> = {
            let mut stmt = tx
                .prepare("SELECT id, genres_json FROM items WHERE category = ?1")
                .map_err(|e| e.to_string())?;
            let collected = stmt
                .query_map(params![category], |row| Ok((row.get(0)?, row.get(1)?)))
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?;
            collected
        };

        for (id, g_json) in rows {
            let list: Vec<String> = serde_json::from_str(&g_json).unwrap_or_default();
            if list.iter().any(|g| g == trimmed) {
                let updated: Vec<String> = list.into_iter().filter(|g| g != trimmed).collect();
                let new_json = serde_json::to_string(&updated).map_err(|e| e.to_string())?;
                tx.execute(
                    "UPDATE items SET genres_json = ?1 WHERE id = ?2",
                    params![new_json, id],
                )
                .map_err(|e| e.to_string())?;
            }
        }

        tx.commit().map_err(|e| e.to_string())?;
        self.load_state()
    }

    pub fn export_backup_json(&self, include_hidden: bool) -> Result<String, String> {
        let state = self.load_state()?;
        let items = if include_hidden {
            state.items
        } else {
            state.items.into_iter().filter(|i| !i.is_hidden).collect()
        };
        let genre_items_by_category: HashMap<String, Vec<GenreItem>> = state
            .genres_by_category
            .into_iter()
            .map(|(k, v)| {
                let filtered = if include_hidden {
                    v
                } else {
                    v.into_iter().filter(|g| !g.is_hidden).collect()
                };
                (k, filtered)
            })
            .collect();
        let backup = BackupPayload {
            version: 3,
            exported_at: now_ts(),
            items,
            custom_genres: HashMap::new(),
            genres_by_category: HashMap::new(),
            genre_items_by_category,
        };
        serde_json::to_string_pretty(&backup).map_err(|e| e.to_string())
    }

    pub fn import_backup_json(&mut self, json_str: &str, mode: &str) -> Result<AppStatePayload, String> {
        let backup: BackupPayload =
            serde_json::from_str(json_str).map_err(|e| format!("Invalid backup JSON: {e}"))?;

        let mut cover_files: Vec<String> = Vec::with_capacity(backup.items.len());
        for item in &backup.items {
            let cf = if item.cover_data_url.trim().is_empty() {
                String::new()
            } else {
                self.save_cover_data_url(&item.cover_data_url)?
            };
            cover_files.push(cf);
        }

        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        if mode == "overwrite" {
            tx.execute("DELETE FROM items", []).map_err(|e| e.to_string())?;
            if !backup.genre_items_by_category.is_empty() || !backup.genres_by_category.is_empty() {
                tx.execute("DELETE FROM genres", []).map_err(|e| e.to_string())?;
            }
        }

        for (idx, item) in backup.items.iter().enumerate() {
            let (cat, hidden) = if item.category == "hidden" {
                ("media", true)
            } else {
                (item.category.as_str(), item.is_hidden)
            };
            let genres_json = serde_json::to_string(&item.genres).map_err(|e| e.to_string())?;
            tx.execute(
                "INSERT OR REPLACE INTO items (id, category, sub_category, title, duration, note, serial_status, is_hidden, genres_json, cover_file, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
                params![
                    item.id,
                    cat,
                    item.sub_category,
                    item.title,
                    item.duration,
                    item.note,
                    item.serial_status,
                    if hidden { 1 } else { 0 },
                    genres_json,
                    cover_files[idx],
                    item.created_at,
                    item.updated_at
                ],
            )
            .map_err(|e| e.to_string())?;

            for g in &item.groups {
                tx.execute(
                    "INSERT OR REPLACE INTO groups (id, item_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, ?4, ?5)",
                    params![g.id, item.id, g.name, if g.is_done { 1 } else { 0 }, g.sort_order],
                )
                .map_err(|e| e.to_string())?;
                for u in &g.units {
                    tx.execute(
                        "INSERT OR REPLACE INTO units (id, group_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, ?4, ?5)",
                        params![u.id, g.id, u.name, if u.is_done { 1 } else { 0 }, u.sort_order],
                    )
                    .map_err(|e| e.to_string())?;
                }
            }
        }

        if !backup.genre_items_by_category.is_empty() {
            for (cat, list) in &backup.genre_items_by_category {
                let target_cat = if cat == "hidden" { "media" } else { cat.as_str() };
                for (idx, g) in list.iter().enumerate() {
                    tx.execute(
                        "INSERT OR REPLACE INTO genres (category, name, sort_order, is_hidden) VALUES (?1, ?2, ?3, ?4)",
                        params![target_cat, g.name, (idx as i64) + 1, if g.is_hidden { 1 } else { 0 }],
                    )
                    .map_err(|e| e.to_string())?;
                }
            }
        } else {
            let merged_genres = if !backup.genres_by_category.is_empty() {
                &backup.genres_by_category
            } else {
                &backup.custom_genres
            };
            for (cat, names) in merged_genres {
                let target_cat = if cat == "hidden" { "media" } else { cat.as_str() };
                for (idx, name) in names.iter().enumerate() {
                    tx.execute(
                        "INSERT OR IGNORE INTO genres (category, name, sort_order, is_hidden) VALUES (?1, ?2, ?3, 0)",
                        params![target_cat, name, (idx as i64) + 1],
                    )
                    .map_err(|e| e.to_string())?;
                }
            }
        }

        tx.commit().map_err(|e| e.to_string())?;
        self.load_state()
    }

    pub fn import_items_batch(
        &mut self,
        items: Vec<CreateItemPayload>,
        done_counts: Vec<usize>,
        mode: &str,
    ) -> Result<AppStatePayload, String> {
        let ts = now_ts();
        let tx = self.conn.transaction().map_err(|e| e.to_string())?;
        if mode == "overwrite" {
            tx.execute("DELETE FROM items", []).map_err(|e| e.to_string())?;
        }

        for (idx, payload) in items.iter().enumerate() {
            if payload.title.trim().is_empty() {
                continue;
            }
            let item_id = Uuid::new_v4().to_string();
            let genres_json = serde_json::to_string(&payload.genres).map_err(|e| e.to_string())?;
            tx.execute(
                "INSERT INTO items (id, category, sub_category, title, duration, note, serial_status, is_hidden, genres_json, cover_file, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, '', ?10, ?11)",
                params![
                    item_id,
                    payload.category,
                    payload.sub_category,
                    payload.title.trim(),
                    payload.duration.trim(),
                    payload.note.trim(),
                    payload.serial_status.trim(),
                    if payload.is_hidden { 1 } else { 0 },
                    genres_json,
                    ts - (idx as i64),
                    ts
                ],
            )
            .map_err(|e| e.to_string())?;

            let mut remaining_done = done_counts.get(idx).copied().unwrap_or(0);
            let groups = if payload.groups.is_empty() {
                vec![crate::models::CreateGroupInput {
                    name: "第 1 季".to_string(),
                    units: Vec::new(),
                }]
            } else {
                payload.groups.clone()
            };

            for (g_idx, g_in) in groups.iter().enumerate() {
                let group_id = Uuid::new_v4().to_string();
                let g_done = if g_in.units.is_empty() && remaining_done > 0 {
                    remaining_done -= 1;
                    1
                } else {
                    0
                };
                tx.execute(
                    "INSERT INTO groups (id, item_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, ?4, ?5)",
                    params![group_id, item_id, g_in.name.trim(), g_done, (g_idx as i64) + 1],
                )
                .map_err(|e| e.to_string())?;

                for (u_idx, u_name) in g_in.units.iter().enumerate() {
                    let unit_id = Uuid::new_v4().to_string();
                    let u_done = if remaining_done > 0 {
                        remaining_done -= 1;
                        1
                    } else {
                        0
                    };
                    tx.execute(
                        "INSERT INTO units (id, group_id, name, is_done, sort_order) VALUES (?1, ?2, ?3, ?4, ?5)",
                        params![unit_id, group_id, u_name.trim(), u_done, (u_idx as i64) + 1],
                    )
                    .map_err(|e| e.to_string())?;
                }
            }
        }

        tx.commit().map_err(|e| e.to_string())?;
        self.load_state()
    }
}
