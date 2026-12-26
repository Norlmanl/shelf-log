use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenreItem {
    pub name: String,
    #[serde(default)]
    pub is_hidden: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnitRecord {
    pub id: String,
    pub group_id: String,
    pub name: String,
    pub is_done: bool,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupRecord {
    pub id: String,
    pub item_id: String,
    pub name: String,
    pub is_done: bool,
    pub sort_order: i64,
    pub units: Vec<UnitRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordItem {
    pub id: String,
    pub category: String,
    pub sub_category: String,
    pub title: String,
    pub duration: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub serial_status: String,
    #[serde(default)]
    pub is_hidden: bool,
    pub genres: Vec<String>,
    pub cover_data_url: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub groups: Vec<GroupRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStatePayload {
    pub items: Vec<RecordItem>,
    pub genres_by_category: HashMap<String, Vec<GenreItem>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateGroupInput {
    pub name: String,
    pub units: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateItemPayload {
    pub category: String,
    pub sub_category: String,
    pub title: String,
    pub duration: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub serial_status: String,
    #[serde(default)]
    pub is_hidden: bool,
    pub genres: Vec<String>,
    pub cover_data_url: String,
    pub groups: Vec<CreateGroupInput>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateItemPayload {
    pub id: String,
    pub category: String,
    pub sub_category: String,
    pub title: String,
    pub duration: String,
    #[serde(default)]
    pub note: String,
    #[serde(default)]
    pub serial_status: String,
    #[serde(default)]
    pub is_hidden: bool,
    pub genres: Vec<String>,
    /// None = keep existing cover; Some("") = remove cover; Some("data:...") = replace cover
    pub cover_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupPayload {
    pub version: u32,
    pub exported_at: i64,
    pub items: Vec<RecordItem>,
    #[serde(default)]
    pub custom_genres: HashMap<String, Vec<String>>,
    #[serde(default)]
    pub genres_by_category: HashMap<String, Vec<String>>,
    #[serde(default)]
    pub genre_items_by_category: HashMap<String, Vec<GenreItem>>,
}
