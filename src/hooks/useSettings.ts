import { useEffect, useState } from "react";
import type { CategoryId } from "../config/categories";

export type ViewMode = "compact" | "poster" | "title";
export type DetailUnitsLayout = "grid" | "list";
export type ExportHiddenPolicy = "follow" | "never" | "always";

export interface CategoryViewPref {
  mode: ViewMode;
  columns: number;
}

export interface CustomSearchEngine {
  id: string;
  name: string;
  urlTemplate: string;
}

export interface ShortcutConfig {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

export interface AppSettings {
  viewByCategory: Record<CategoryId, CategoryViewPref>;
  showProgressPct: boolean;
  showSerialBadge: boolean;
  showCardNote: boolean;
  detailUnitsLayout: DetailUnitsLayout;
  defaultSearchEngine: string;
  searchQueryTemplate: string;
  customSearchEngines: CustomSearchEngine[];
  googleApiKey: string;
  googleCx: string;
  defaultMetadataSource: string;
  tmdbApiKey: string;
  bangumiToken: string;
  allowNsfwMetadata: boolean;
  blurNsfwPreview: boolean;
  hiddenShortcut: ShortcutConfig;
  defaultBatchAdd: number;
  defaultBatchDelete: number;
  confirmDestructiveDelete: boolean;
  exportHiddenPolicy: ExportHiddenPolicy;
  autoCheckUpdateOnStart: boolean;
}

export const BUILTIN_SEARCH_ENGINES: { id: string; name: string; desc: string }[] = [
  { id: "bing_cn", name: "Bing 图片（国内）", desc: "综合搜图，中文片名覆盖最全（前 15 张）" },
  { id: "bing_global", name: "Bing 图片（国际）", desc: "综合搜图，外语海报更丰富（前 15 张）" },
  { id: "google_cse", name: "Google 官方搜图（前15张）", desc: "Google Custom Search JSON API（免费 100 次/天，需填 Key 与 CX）" },
  { id: "bangumi", name: "Bangumi 番组计划", desc: "动画、漫画、轻小说、日剧竖版封面（前 15 张）" },
  { id: "itunes", name: "iTunes 封面库", desc: "电影、美剧、英文原版书高清海报（前 15 张）" },
  { id: "wikimedia", name: "Wikimedia Commons", desc: "维基共享图库，稳定无反爬（前 15 张）" },
];

export const BUILTIN_METADATA_SOURCES: { id: string; name: string; desc: string }[] = [
  { id: "bangumi", name: "Bangumi 番组计划", desc: "免 Key · 动画/漫画/轻小说/日剧（含单集中文名）" },
  { id: "wiki_cn", name: "中文维基（自动桥接剧集）", desc: "免 Key · 搜中文译名（如老友记）自动补全分季与中文简介" },
  { id: "tvmaze", name: "TVMaze", desc: "免 Key · 美剧/英剧（中文名自动走维基桥接）" },
  { id: "itunes", name: "iTunes 资料库", desc: "免 Key · 电影/剧集/电子书（含时长与简介）" },
  { id: "openlibrary", name: "Open Library", desc: "免 Key · 小说与图书（含作者与简介）" },
  { id: "tmdb", name: "TMDB（需填 Key）", desc: "国剧/韩剧/电影资料最全（中文简介与分季）" },
];

export const DEFAULT_VIEW_BY_CATEGORY: Record<CategoryId, CategoryViewPref> = {
  media: { mode: "compact", columns: 1 },
  manga: { mode: "compact", columns: 1 },
  novel: { mode: "compact", columns: 1 },
  study: { mode: "compact", columns: 1 },
};

export const DEFAULT_SETTINGS: AppSettings = {
  viewByCategory: DEFAULT_VIEW_BY_CATEGORY,
  showProgressPct: true,
  showSerialBadge: true,
  showCardNote: true,
  detailUnitsLayout: "grid",
  defaultSearchEngine: "bing_cn",
  searchQueryTemplate: "{title} 封面 海报",
  customSearchEngines: [],
  googleApiKey: "",
  googleCx: "",
  defaultMetadataSource: "bangumi",
  tmdbApiKey: "",
  bangumiToken: "",
  allowNsfwMetadata: false,
  blurNsfwPreview: true,
  hiddenShortcut: { ctrl: true, shift: true, alt: false, key: "h" },
  defaultBatchAdd: 10,
  defaultBatchDelete: 5,
  confirmDestructiveDelete: true,
  exportHiddenPolicy: "follow",
  autoCheckUpdateOnStart: false,
};

const SETTINGS_STORAGE_KEY = "shelflog_app_settings_v110";

export function formatShortcut(sc: ShortcutConfig): string {
  const parts: string[] = [];
  if (sc.ctrl) parts.push("Ctrl");
  if (sc.shift) parts.push("Shift");
  if (sc.alt) parts.push("Alt");
  parts.push(sc.key.toUpperCase());
  return parts.join(" + ");
}

export function matchesShortcut(e: KeyboardEvent, sc: ShortcutConfig): boolean {
  const ctrlOk = sc.ctrl ? e.ctrlKey || e.metaKey : !e.ctrlKey && !e.metaKey;
  const shiftOk = sc.shift === e.shiftKey;
  const altOk = sc.alt === e.altKey;
  const keyOk = e.key.toLowerCase() === sc.key.toLowerCase();
  return ctrlOk && shiftOk && altOk && keyOk;
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        viewByCategory: {
          ...DEFAULT_VIEW_BY_CATEGORY,
          ...(parsed.viewByCategory ?? {}),
        },
        hiddenShortcut: {
          ...DEFAULT_SETTINGS.hiddenShortcut,
          ...(parsed.hiddenShortcut ?? {}),
        },
        customSearchEngines: Array.isArray(parsed.customSearchEngines)
          ? parsed.customSearchEngines
          : [],
      };
    }
  } catch {
    // ignore corrupted settings
  }
  return DEFAULT_SETTINGS;
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const updateCategoryView = (
    cat: CategoryId,
    patch: Partial<CategoryViewPref>
  ) => {
    setSettings((prev) => ({
      ...prev,
      viewByCategory: {
        ...prev.viewByCategory,
        [cat]: {
          ...(prev.viewByCategory[cat] ?? { mode: "compact", columns: 1 }),
          ...patch,
        },
      },
    }));
  };

  const resetAllSettings = () => {
    setSettings(DEFAULT_SETTINGS);
  };

  return {
    settings,
    setSettings,
    updateSettings,
    updateCategoryView,
    resetAllSettings,
  };
}
