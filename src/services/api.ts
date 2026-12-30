import { invoke } from "@tauri-apps/api/core";
import { CATEGORIES } from "../config/categories";
import type {
  AppStatePayload,
  CoverSearchResult,
  CreateItemPayload,
  GenreItem,
  GroupRecord,
  MetadataDetailResult,
  MetadataSearchCandidate,
  RecordItem,
  UnitRecord,
  UpdateItemPayload,
} from "../types/record";

const LOCAL_STORAGE_KEY = "shelflog_browser_fallback_v3";

function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function defaultGenresMap(): Record<string, GenreItem[]> {
  const map: Record<string, GenreItem[]> = {};
  for (const c of CATEGORIES) {
    map[c.id] = c.presetGenres.map((name) => ({ name, isHidden: false }));
  }
  return map;
}

function readLocal(): AppStatePayload {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppStatePayload;
      return {
        items: parsed.items ?? [],
        genresByCategory: parsed.genresByCategory ?? defaultGenresMap(),
      };
    }
  } catch {
    // ignore
  }
  return { items: [], genresByCategory: defaultGenresMap() };
}

function writeLocal(data: AppStatePayload): void {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
}

export const api = {
  async getDataDir(): Promise<string> {
    if (isTauriEnv()) return invoke<string>("get_data_dir");
    return "浏览器本地存储 (localStorage)";
  },

  async openDataDir(): Promise<void> {
    if (isTauriEnv()) return invoke<void>("open_data_dir");
  },

  async changeDataDir(parentDir: string): Promise<string> {
    if (isTauriEnv()) return invoke<string>("change_data_dir", { parentDir });
    return "浏览器本地存储 (localStorage)";
  },

  async loadState(): Promise<AppStatePayload> {
    if (isTauriEnv()) return invoke<AppStatePayload>("load_state");
    return readLocal();
  },

  async createItem(payload: CreateItemPayload): Promise<RecordItem> {
    if (isTauriEnv()) return invoke<RecordItem>("create_item", { payload });
    const state = readLocal();
    const now = Math.floor(Date.now() / 1000);
    const id = crypto.randomUUID();
    const groups: GroupRecord[] = payload.groups.map((g, gi) => {
      const gid = crypto.randomUUID();
      return {
        id: gid,
        itemId: id,
        name: g.name,
        isDone: false,
        sortOrder: gi + 1,
        units: g.units.map((un, ui) => ({
          id: crypto.randomUUID(),
          groupId: gid,
          name: un,
          isDone: false,
          sortOrder: ui + 1,
        })),
      };
    });
    const item: RecordItem = {
      id,
      category: payload.category,
      subCategory: payload.subCategory,
      title: payload.title,
      duration: payload.duration,
      note: payload.note,
      serialStatus: payload.serialStatus,
      isHidden: payload.isHidden,
      genres: payload.genres,
      coverDataUrl: payload.coverDataUrl,
      createdAt: now,
      updatedAt: now,
      groups,
    };
    state.items.unshift(item);
    writeLocal(state);
    return item;
  },

  async updateItem(payload: UpdateItemPayload): Promise<void> {
    if (isTauriEnv()) return invoke<void>("update_item", { payload });
    const state = readLocal();
    const target = state.items.find((i) => i.id === payload.id);
    if (target) {
      target.category = payload.category;
      target.subCategory = payload.subCategory;
      target.title = payload.title;
      target.duration = payload.duration;
      target.note = payload.note;
      target.serialStatus = payload.serialStatus;
      target.isHidden = payload.isHidden;
      target.genres = payload.genres;
      if (payload.coverDataUrl !== null) target.coverDataUrl = payload.coverDataUrl;
      target.updatedAt = Math.floor(Date.now() / 1000);
      writeLocal(state);
    }
  },

  async renameItem(itemId: string, title: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("rename_item", { itemId, title });
    const state = readLocal();
    const target = state.items.find((i) => i.id === itemId);
    if (target) {
      target.title = title;
      writeLocal(state);
    }
  },

  async updateItemNote(itemId: string, note: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("update_item_note", { itemId, note });
    const state = readLocal();
    const target = state.items.find((i) => i.id === itemId);
    if (target) {
      target.note = note;
      writeLocal(state);
    }
  },

  async updateSerialStatus(itemId: string, serialStatus: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("update_serial_status", { itemId, serialStatus });
    const state = readLocal();
    const target = state.items.find((i) => i.id === itemId);
    if (target) {
      target.serialStatus = serialStatus as RecordItem["serialStatus"];
      writeLocal(state);
    }
  },

  async toggleItemHidden(itemId: string, isHidden: boolean): Promise<void> {
    if (isTauriEnv()) return invoke<void>("toggle_item_hidden", { itemId, isHidden });
    const state = readLocal();
    const target = state.items.find((i) => i.id === itemId);
    if (target) {
      target.isHidden = isHidden;
      writeLocal(state);
    }
  },

  async deleteItem(itemId: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("delete_item", { itemId });
    const state = readLocal();
    state.items = state.items.filter((i) => i.id !== itemId);
    writeLocal(state);
  },

  async addGroup(itemId: string, name: string): Promise<GroupRecord> {
    if (isTauriEnv()) return invoke<GroupRecord>("add_group", { itemId, name });
    const state = readLocal();
    const item = state.items.find((i) => i.id === itemId);
    const group: GroupRecord = {
      id: crypto.randomUUID(),
      itemId,
      name,
      isDone: false,
      sortOrder: (item?.groups.length ?? 0) + 1,
      units: [],
    };
    item?.groups.push(group);
    writeLocal(state);
    return group;
  },

  async deleteGroup(groupId: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("delete_group", { groupId });
    const state = readLocal();
    for (const item of state.items) {
      if (item.groups.some((g) => g.id === groupId) && item.groups.length > 1) {
        item.groups = item.groups.filter((g) => g.id !== groupId);
      }
    }
    writeLocal(state);
  },

  async batchDeleteGroups(itemId: string, groupIds: string[]): Promise<void> {
    if (isTauriEnv()) return invoke<void>("batch_delete_groups", { itemId, groupIds });
    const state = readLocal();
    const item = state.items.find((i) => i.id === itemId);
    if (item && item.groups.length > groupIds.length) {
      const del = new Set(groupIds);
      item.groups = item.groups.filter((g) => !del.has(g.id));
      writeLocal(state);
    }
  },

  async renameGroup(groupId: string, name: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("rename_group", { groupId, name });
    const state = readLocal();
    for (const item of state.items) {
      const g = item.groups.find((x) => x.id === groupId);
      if (g) g.name = name;
    }
    writeLocal(state);
  },

  async toggleGroupDone(groupId: string, isDone: boolean): Promise<void> {
    if (isTauriEnv()) return invoke<void>("toggle_group_done", { groupId, isDone });
    const state = readLocal();
    for (const item of state.items) {
      const g = item.groups.find((x) => x.id === groupId);
      if (g) {
        g.isDone = isDone;
        g.units.forEach((u) => (u.isDone = isDone));
      }
    }
    writeLocal(state);
  },

  async toggleItemDone(itemId: string, isDone: boolean): Promise<void> {
    if (isTauriEnv()) return invoke<void>("toggle_item_done", { itemId, isDone });
    const state = readLocal();
    const item = state.items.find((i) => i.id === itemId);
    if (item) {
      item.groups.forEach((g) => {
        g.isDone = isDone;
        g.units.forEach((u) => (u.isDone = isDone));
      });
    }
    writeLocal(state);
  },

  async addUnit(groupId: string, name: string): Promise<UnitRecord> {
    if (isTauriEnv()) return invoke<UnitRecord>("add_unit", { groupId, name });
    const state = readLocal();
    let created: UnitRecord = {
      id: crypto.randomUUID(),
      groupId,
      name,
      isDone: false,
      sortOrder: 1,
    };
    for (const item of state.items) {
      const g = item.groups.find((x) => x.id === groupId);
      if (g) {
        created = {
          id: crypto.randomUUID(),
          groupId,
          name,
          isDone: false,
          sortOrder: g.units.length + 1,
        };
        g.units.push(created);
      }
    }
    writeLocal(state);
    return created;
  },

  async batchAddUnits(groupId: string, names: string[]): Promise<UnitRecord[]> {
    if (isTauriEnv()) return invoke<UnitRecord[]>("batch_add_units", { groupId, names });
    const state = readLocal();
    const created: UnitRecord[] = [];
    for (const item of state.items) {
      const g = item.groups.find((x) => x.id === groupId);
      if (g) {
        const start = g.units.length + 1;
        names.forEach((name, idx) => {
          const u: UnitRecord = {
            id: crypto.randomUUID(),
            groupId,
            name,
            isDone: false,
            sortOrder: start + idx,
          };
          g.units.push(u);
          created.push(u);
        });
      }
    }
    writeLocal(state);
    return created;
  },

  async deleteUnit(unitId: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("delete_unit", { unitId });
    const state = readLocal();
    for (const item of state.items) {
      for (const g of item.groups) {
        g.units = g.units.filter((u) => u.id !== unitId);
      }
    }
    writeLocal(state);
  },

  async batchDeleteUnits(unitIds: string[]): Promise<void> {
    if (isTauriEnv()) return invoke<void>("batch_delete_units", { unitIds });
    const del = new Set(unitIds);
    const state = readLocal();
    for (const item of state.items) {
      for (const g of item.groups) {
        g.units = g.units.filter((u) => !del.has(u.id));
      }
    }
    writeLocal(state);
  },

  async renameUnit(unitId: string, name: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("rename_unit", { unitId, name });
    const state = readLocal();
    for (const item of state.items) {
      for (const g of item.groups) {
        const u = g.units.find((x) => x.id === unitId);
        if (u) u.name = name;
      }
    }
    writeLocal(state);
  },

  async toggleUnitDone(unitId: string, isDone: boolean): Promise<void> {
    if (isTauriEnv()) return invoke<void>("toggle_unit_done", { unitId, isDone });
    const state = readLocal();
    for (const item of state.items) {
      for (const g of item.groups) {
        const u = g.units.find((x) => x.id === unitId);
        if (u) u.isDone = isDone;
      }
    }
    writeLocal(state);
  },

  async addCustomGenre(
    category: string,
    name: string,
    isHidden = false
  ): Promise<void> {
    if (isTauriEnv()) {
      return invoke<void>("add_custom_genre", { category, name, isHidden });
    }
    const state = readLocal();
    const list = state.genresByCategory[category] ?? [];
    if (!list.some((g) => g.name === name)) {
      state.genresByCategory[category] = [...list, { name, isHidden }];
      writeLocal(state);
    }
  },

  async toggleGenreHidden(
    category: string,
    name: string,
    isHidden: boolean
  ): Promise<AppStatePayload> {
    if (isTauriEnv()) {
      return invoke<AppStatePayload>("toggle_genre_hidden", {
        category,
        name,
        isHidden,
      });
    }
    const state = readLocal();
    const list = state.genresByCategory[category] ?? [];
    state.genresByCategory[category] = list.map((g) =>
      g.name === name ? { ...g, isHidden } : g
    );
    writeLocal(state);
    return state;
  },

  async renameGenre(
    category: string,
    oldName: string,
    newName: string
  ): Promise<AppStatePayload> {
    if (isTauriEnv()) {
      return invoke<AppStatePayload>("rename_genre", {
        category,
        oldName,
        newName,
      });
    }
    const state = readLocal();
    const list = state.genresByCategory[category] ?? [];
    const seen = new Set<string>();
    const updated: GenreItem[] = [];
    for (const g of list) {
      const mapped = g.name === oldName ? newName : g.name;
      if (!seen.has(mapped)) {
        seen.add(mapped);
        updated.push({ ...g, name: mapped });
      }
    }
    state.genresByCategory[category] = updated;
    for (const item of state.items) {
      if (item.category === category && item.genres.includes(oldName)) {
        item.genres = Array.from(
          new Set(item.genres.map((g) => (g === oldName ? newName : g)))
        );
      }
    }
    writeLocal(state);
    return state;
  },

  async deleteGenre(category: string, name: string): Promise<AppStatePayload> {
    if (isTauriEnv()) {
      return invoke<AppStatePayload>("delete_genre", { category, name });
    }
    const state = readLocal();
    state.genresByCategory[category] = (
      state.genresByCategory[category] ?? []
    ).filter((g) => g.name !== name);
    for (const item of state.items) {
      if (item.category === category) {
        item.genres = item.genres.filter((g) => g !== name);
      }
    }
    writeLocal(state);
    return state;
  },

  async openExternalUrl(url: string): Promise<void> {
    if (isTauriEnv()) return invoke<void>("open_external_url", { url });
    window.open(url, "_blank", "noopener,noreferrer");
  },

  async searchCoverImages(
    query: string,
    engineId = "bing_cn",
    customUrlTemplate?: string,
    googleApiKey?: string,
    googleCx?: string
  ): Promise<CoverSearchResult[]> {
    if (isTauriEnv()) {
      return invoke<CoverSearchResult[]>("search_cover_images", {
        query,
        engineId,
        customUrlTemplate: customUrlTemplate ?? null,
        googleApiKey: googleApiKey ?? null,
        googleCx: googleCx ?? null,
      });
    }
    throw new Error("联网搜封面请在桌面端 .exe 中使用");
  },

  async fetchCoverDataUrl(url: string): Promise<string> {
    if (isTauriEnv()) {
      return invoke<string>("fetch_cover_data_url", { url });
    }
    throw new Error("联网下载封面请在桌面端 .exe 中使用");
  },

  async searchMetadata(
    query: string,
    source = "bangumi",
    category = "media",
    tmdbApiKey?: string,
    bangumiToken?: string,
    allowNsfw = false
  ): Promise<MetadataSearchCandidate[]> {
    if (isTauriEnv()) {
      return invoke<MetadataSearchCandidate[]>("search_metadata", {
        query,
        source,
        category,
        tmdbApiKey: tmdbApiKey ?? null,
        bangumiToken: bangumiToken ?? null,
        allowNsfw,
      });
    }
    throw new Error("联网搜资料请在桌面端 .exe 中使用");
  },

  async fetchMetadataDetail(
    source: string,
    externalId: string,
    category = "media",
    tmdbApiKey?: string,
    bangumiToken?: string
  ): Promise<MetadataDetailResult> {
    if (isTauriEnv()) {
      return invoke<MetadataDetailResult>("fetch_metadata_detail", {
        source,
        externalId,
        category,
        tmdbApiKey: tmdbApiKey ?? null,
        bangumiToken: bangumiToken ?? null,
      });
    }
    throw new Error("联网拉取资料详情请在桌面端 .exe 中使用");
  },

  async exportBackupJson(includeHidden = true): Promise<string> {
    if (isTauriEnv()) {
      return invoke<string>("export_backup_json", { includeHidden });
    }
    const state = readLocal();
    const items = includeHidden
      ? state.items
      : state.items.filter((i) => !i.isHidden);
    return JSON.stringify(
      {
        version: 2,
        exportedAt: Math.floor(Date.now() / 1000),
        items,
        genresByCategory: state.genresByCategory,
      },
      null,
      2
    );
  },

  async importBackupJson(
    jsonStr: string,
    mode: "merge" | "overwrite" = "merge"
  ): Promise<AppStatePayload> {
    if (isTauriEnv()) {
      return invoke<AppStatePayload>("import_backup_json", { jsonStr, mode });
    }
    const parsed = JSON.parse(jsonStr) as Partial<AppStatePayload>;
    const current = readLocal();
    const nextItems =
      mode === "overwrite"
        ? parsed.items ?? []
        : [
            ...(parsed.items ?? []),
            ...current.items.filter(
              (old) => !(parsed.items ?? []).some((n) => n.id === old.id)
            ),
          ];
    const merged: AppStatePayload = {
      items: nextItems,
      genresByCategory:
        mode === "overwrite"
          ? parsed.genresByCategory ?? defaultGenresMap()
          : { ...current.genresByCategory, ...(parsed.genresByCategory ?? {}) },
    };
    writeLocal(merged);
    return merged;
  },

  async importItemsBatch(
    items: CreateItemPayload[],
    doneCounts: number[],
    mode: "merge" | "overwrite" = "merge"
  ): Promise<AppStatePayload> {
    if (isTauriEnv()) {
      return invoke<AppStatePayload>("import_items_batch", {
        items,
        doneCounts,
        mode,
      });
    }
    const state =
      mode === "overwrite"
        ? { items: [], genresByCategory: defaultGenresMap() }
        : readLocal();
    const now = Math.floor(Date.now() / 1000);
    items.forEach((payload, idx) => {
      let rem = doneCounts[idx] ?? 0;
      const id = crypto.randomUUID();
      const groups: GroupRecord[] = (
        payload.groups.length
          ? payload.groups
          : [{ name: "第 1 季", units: [] }]
      ).map((g, gi) => {
        const gid = crypto.randomUUID();
        const gDone = g.units.length === 0 && rem > 0 ? (rem--, true) : false;
        return {
          id: gid,
          itemId: id,
          name: g.name,
          isDone: gDone,
          sortOrder: gi + 1,
          units: g.units.map((un, ui) => {
            const uDone = rem > 0 ? (rem--, true) : false;
            return {
              id: crypto.randomUUID(),
              groupId: gid,
              name: un,
              isDone: uDone,
              sortOrder: ui + 1,
            };
          }),
        };
      });
      state.items.unshift({
        id,
        category: payload.category,
        subCategory: payload.subCategory,
        title: payload.title,
        duration: payload.duration,
        note: payload.note,
        serialStatus: payload.serialStatus,
        isHidden: payload.isHidden,
        genres: payload.genres,
        coverDataUrl: "",
        createdAt: now - idx,
        updatedAt: now,
        groups,
      });
    });
    writeLocal(state);
    return state;
  },
};
