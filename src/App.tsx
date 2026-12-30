import { useEffect, useMemo, useState } from "react";
import {
  AlignJustify,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  EyeOff,
  FileSpreadsheet,
  LayoutGrid,
  List,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  Settings2,
  Sun,
  X,
} from "lucide-react";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import {
  CATEGORIES,
  SERIAL_STATUS_OPTIONS,
  getCategoryConfig,
  type CategoryId,
  type SerialStatus,
} from "./config/categories";
import { DetailModal } from "./components/DetailModal";
import { GenreManagerModal } from "./components/GenreManagerModal";
import { ItemModal } from "./components/ItemModal";
import {
  ListTransferModal,
  type ImportMode,
} from "./components/ListTransferModal";
import { ProgressCircle } from "./components/ProgressCircle";
import { RecordCard } from "./components/RecordCard";
import { SettingsModal } from "./components/SettingsModal";
import { UpdateButton } from "./components/UpdateButton";
import {
  formatShortcut,
  matchesShortcut,
  useSettings,
  type ViewMode,
} from "./hooks/useSettings";
import { useTheme } from "./hooks/useTheme";
import { api } from "./services/api";
import {
  getItemProgress,
  type CreateItemPayload,
  type GenreItem,
  type RecordItem,
  type UpdateItemPayload,
} from "./types/record";
import {
  buildListCsv,
  buildListMarkdown,
  parseListCsv,
} from "./utils/listTransfer";

const APP_VERSION = "1.1.3";

type StatusFilter = "all" | "unread" | "in_progress" | "done";
type SerialFilter = "all" | Exclude<SerialStatus, "">;
type SortBy = "default" | "alpha" | "progress";
type SortDir = "asc" | "desc";

const SORT_STORAGE_KEY = "shelflog_sort_pref_v1";

function loadSortPref(): { sortBy: SortBy; sortDir: SortDir } {
  try {
    const raw = localStorage.getItem(SORT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { sortBy?: SortBy; sortDir?: SortDir };
      if (
        (parsed.sortBy === "default" ||
          parsed.sortBy === "alpha" ||
          parsed.sortBy === "progress") &&
        (parsed.sortDir === "asc" || parsed.sortDir === "desc")
      ) {
        return { sortBy: parsed.sortBy, sortDir: parsed.sortDir };
      }
    }
  } catch {
    // ignore
  }
  return { sortBy: "default", sortDir: "desc" };
}

export default function App() {
  const { mode: themeMode, setMode: setThemeMode, cycleTheme } = useTheme();
  const {
    settings,
    updateSettings,
    updateCategoryView,
    resetAllSettings,
  } = useSettings();

  const [items, setItems] = useState<RecordItem[]>([]);
  const [genresByCategory, setGenresByCategory] = useState<
    Record<string, GenreItem[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState("");
  const [dataDir, setDataDir] = useState("");

  const [activeCat, setActiveCat] = useState<CategoryId>("media");
  const [showHidden, setShowHidden] = useState(false);
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [activeSubCat, setActiveSubCat] = useState("全部");
  const [activeGenre, setActiveGenre] = useState("全部题材");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [serialFilter, setSerialFilter] = useState<SerialFilter>("all");
  const [sortPref, setSortPref] = useState<{ sortBy: SortBy; sortDir: SortDir }>(
    () => loadSortPref()
  );
  const [search, setSearch] = useState("");
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [previewCover, setPreviewCover] = useState<{ src: string; alt: string } | null>(
    null
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [genreModalOpen, setGenreModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RecordItem | null>(null);

  useEffect(() => {
    localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify(sortPref));
  }, [sortPref]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 3200);
  };

  const refresh = async () => {
    const data = await api.loadState();
    setItems(data.items);
    setGenresByCategory(data.genresByCategory);
  };

  useEffect(() => {
    void Promise.all([refresh(), api.getDataDir().then(setDataDir)]).finally(
      () => setLoading(false)
    );
  }, []);

  // Global custom shortcut to toggle hidden records & hidden genres
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesShortcut(e, settings.hiddenShortcut)) {
        e.preventDefault();
        setShowHidden((prev) => {
          const next = !prev;
          if (!next) {
            setOnlyHidden(false);
            setModalOpen(false);
            setDetailItemId((currId) => {
              const target = items.find((i) => i.id === currId);
              return target?.isHidden ? null : currId;
            });
            flash("已隐藏隐私记录与隐藏标签");
          } else {
            flash(
              `已显示隐藏记录与隐藏标签（再次按 ${formatShortcut(
                settings.hiddenShortcut
              )} 隐藏）`
            );
          }
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settings.hiddenShortcut, items]);

  const handleChangeDataDir = async () => {
    try {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: "选择存放软件数据的文件夹（将自动生成 ShelfLogData 文件夹）",
      });
      if (!selected || typeof selected !== "string") return;
      const newDir = await api.changeDataDir(selected);
      setDataDir(newDir);
      await refresh();
      flash(`数据目录已切换并自动创建：${newDir}`);
    } catch (err) {
      flash(`切换目录失败：${String(err)}`);
    }
  };

  const handleOpenDataDir = async () => {
    try {
      await api.openDataDir();
    } catch (err) {
      flash(`打开目录失败：${String(err)}`);
    }
  };

  const catConfig = getCategoryConfig(activeCat);
  const viewPref = settings.viewByCategory[activeCat] ?? {
    mode: "compact" as ViewMode,
    columns: 1,
  };

  const managedCatGenres: GenreItem[] = useMemo(
    () =>
      genresByCategory[activeCat] ??
      catConfig.presetGenres.map((name) => ({ name, isHidden: false })),
    [activeCat, catConfig.presetGenres, genresByCategory]
  );

  const hiddenGenreNames = useMemo(
    () => new Set(managedCatGenres.filter((g) => g.isHidden).map((g) => g.name)),
    [managedCatGenres]
  );

  // If hidden mode turns off while filtering by a hidden genre, reset genre filter
  useEffect(() => {
    if (!showHidden && activeGenre !== "全部题材" && hiddenGenreNames.has(activeGenre)) {
      setActiveGenre("全部题材");
    }
  }, [showHidden, activeGenre, hiddenGenreNames]);

  const visibleFilterGenres = useMemo(() => {
    const list: GenreItem[] = managedCatGenres.filter(
      (g) => showHidden || !g.isHidden
    );
    const seen = new Set(list.map((g) => g.name));
    items
      .filter((i) => i.category === activeCat && (showHidden || !i.isHidden))
      .forEach((i) => {
        i.genres.forEach((g) => {
          if (!seen.has(g) && (showHidden || !hiddenGenreNames.has(g))) {
            seen.add(g);
            list.push({ name: g, isHidden: hiddenGenreNames.has(g) });
          }
        });
      });
    return list;
  }, [activeCat, managedCatGenres, items, showHidden, hiddenGenreNames]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (item.category !== activeCat) return false;
      if (!showHidden && item.isHidden) return false;
      if (showHidden && onlyHidden && !item.isHidden) return false;
      if (
        catConfig.hasSub &&
        activeSubCat !== "全部" &&
        item.subCategory !== activeSubCat
      ) {
        return false;
      }
      if (activeGenre !== "全部题材" && !item.genres.includes(activeGenre)) {
        return false;
      }
      if (statusFilter !== "all") {
        const p = getItemProgress(item);
        if (statusFilter === "unread" && p > 0) return false;
        if (statusFilter === "in_progress" && (p <= 0 || p >= 1)) return false;
        if (statusFilter === "done" && p < 1) return false;
      }
      if (
        catConfig.supportsSerialStatus &&
        serialFilter !== "all" &&
        item.serialStatus !== serialFilter
      ) {
        return false;
      }
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.genres
            .filter((g) => showHidden || !hiddenGenreNames.has(g))
            .some((g) => g.toLowerCase().includes(q)) ||
          item.duration.toLowerCase().includes(q) ||
          item.note.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const list = [...filtered];
    if (sortPref.sortBy === "alpha") {
      list.sort((a, b) => {
        const cmp = a.title.localeCompare(b.title, "zh-CN", {
          numeric: true,
          sensitivity: "base",
        });
        return sortPref.sortDir === "asc" ? cmp : -cmp;
      });
    } else if (sortPref.sortBy === "progress") {
      list.sort((a, b) => {
        const diff = getItemProgress(a) - getItemProgress(b);
        if (diff !== 0) return sortPref.sortDir === "asc" ? diff : -diff;
        return a.title.localeCompare(b.title, "zh-CN", {
          numeric: true,
          sensitivity: "base",
        });
      });
    } else if (sortPref.sortDir === "asc") {
      list.reverse();
    }
    return list;
  }, [
    items,
    activeCat,
    showHidden,
    onlyHidden,
    catConfig.hasSub,
    catConfig.supportsSerialStatus,
    activeSubCat,
    activeGenre,
    statusFilter,
    serialFilter,
    sortPref,
    search,
    hiddenGenreNames,
  ]);

  const detailItem = useMemo(
    () => (detailItemId ? items.find((i) => i.id === detailItemId) ?? null : null),
    [detailItemId, items]
  );

  // CRUD handlers
  const handleCreate = async (payload: CreateItemPayload) => {
    const created = await api.createItem(payload);
    setItems((prev) => [created, ...prev]);
    setActiveCat(payload.category);
    if (getCategoryConfig(payload.category).hasSub) setActiveSubCat("全部");
    setActiveGenre("全部题材");
    if (created.isHidden && !showHidden) {
      flash(
        `已创建隐藏记录（按 ${formatShortcut(settings.hiddenShortcut)} 查看）`
      );
    }
    if (
      created.groups.length > 1 ||
      created.groups.some((g) => g.units.length > 0)
    ) {
      setExpandedItems((prev) => ({ ...prev, [created.id]: true }));
    }
  };

  const handleUpdate = async (payload: UpdateItemPayload) => {
    await api.updateItem(payload);
    await refresh();
  };

  const handleRenameItem = async (itemId: string, title: string) => {
    await api.renameItem(itemId, title);
    setItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, title } : i))
    );
  };

  const handleUpdateNote = async (itemId: string, note: string) => {
    await api.updateItemNote(itemId, note);
    setItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, note } : i))
    );
    flash("备注已保存");
  };

  const handleUpdateSerialStatus = async (
    itemId: string,
    serialStatus: SerialStatus
  ) => {
    await api.updateSerialStatus(itemId, serialStatus);
    setItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, serialStatus } : i))
    );
  };

  const handleDeleteItem = async (itemId: string) => {
    await api.deleteItem(itemId);
    setItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  const handleAddGroup = async (itemId: string, name: string) => {
    const created = await api.addGroup(itemId, name);
    setItems((prev) =>
      prev.map((i) =>
        i.id === itemId ? { ...i, groups: [...i.groups, created] } : i
      )
    );
    setExpandedItems((prev) => ({ ...prev, [itemId]: true }));
  };

  const handleDeleteGroup = async (groupId: string) => {
    await api.deleteGroup(groupId);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        groups: i.groups.filter((g) => g.id !== groupId),
      }))
    );
  };

  const handleBatchDeleteGroups = async (itemId: string, groupIds: string[]) => {
    await api.batchDeleteGroups(itemId, groupIds);
    const del = new Set(groupIds);
    setItems((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? { ...i, groups: i.groups.filter((g) => !del.has(g.id)) }
          : i
      )
    );
  };

  const handleRenameGroup = async (groupId: string, name: string) => {
    await api.renameGroup(groupId, name);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        groups: i.groups.map((g) => (g.id === groupId ? { ...g, name } : g)),
      }))
    );
  };

  const handleToggleGroupDone = async (groupId: string, isDone: boolean) => {
    await api.toggleGroupDone(groupId, isDone);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        groups: i.groups.map((g) =>
          g.id === groupId
            ? { ...g, isDone, units: g.units.map((u) => ({ ...u, isDone })) }
            : g
        ),
      }))
    );
  };

  const handleToggleItemDone = async (itemId: string, isDone: boolean) => {
    await api.toggleItemDone(itemId, isDone);
    setItems((prev) =>
      prev.map((i) =>
        i.id === itemId
          ? {
              ...i,
              groups: i.groups.map((g) => ({
                ...g,
                isDone,
                units: g.units.map((u) => ({ ...u, isDone })),
              })),
            }
          : i
      )
    );
  };

  const handleAddUnit = async (groupId: string, name: string) => {
    const created = await api.addUnit(groupId, name);
    let ownerItemId = "";
    setItems((prev) =>
      prev.map((i) => {
        if (i.groups.some((g) => g.id === groupId)) {
          ownerItemId = i.id;
          return {
            ...i,
            groups: i.groups.map((g) =>
              g.id === groupId ? { ...g, units: [...g.units, created] } : g
            ),
          };
        }
        return i;
      })
    );
    if (ownerItemId) {
      setExpandedItems((prev) => ({ ...prev, [ownerItemId]: true }));
    }
  };

  const handleBatchAddUnits = async (groupId: string, names: string[]) => {
    const created = await api.batchAddUnits(groupId, names);
    let ownerItemId = "";
    setItems((prev) =>
      prev.map((i) => {
        if (i.groups.some((g) => g.id === groupId)) {
          ownerItemId = i.id;
          return {
            ...i,
            groups: i.groups.map((g) =>
              g.id === groupId ? { ...g, units: [...g.units, ...created] } : g
            ),
          };
        }
        return i;
      })
    );
    if (ownerItemId) {
      setExpandedItems((prev) => ({ ...prev, [ownerItemId]: true }));
    }
  };

  const handleDeleteUnit = async (unitId: string) => {
    await api.deleteUnit(unitId);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        groups: i.groups.map((g) => ({
          ...g,
          units: g.units.filter((u) => u.id !== unitId),
        })),
      }))
    );
  };

  const handleBatchDeleteUnits = async (unitIds: string[]) => {
    await api.batchDeleteUnits(unitIds);
    const del = new Set(unitIds);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        groups: i.groups.map((g) => ({
          ...g,
          units: g.units.filter((u) => !del.has(u.id)),
        })),
      }))
    );
  };

  const handleRenameUnit = async (unitId: string, name: string) => {
    await api.renameUnit(unitId, name);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        groups: i.groups.map((g) => ({
          ...g,
          units: g.units.map((u) => (u.id === unitId ? { ...u, name } : u)),
        })),
      }))
    );
  };

  const handleToggleUnitDone = async (unitId: string, isDone: boolean) => {
    await api.toggleUnitDone(unitId, isDone);
    setItems((prev) =>
      prev.map((i) => ({
        ...i,
        groups: i.groups.map((g) => ({
          ...g,
          units: g.units.map((u) => (u.id === unitId ? { ...u, isDone } : u)),
        })),
      }))
    );
  };

  // Genre management
  const handleAddCustomGenre = async (
    cat: CategoryId,
    name: string,
    isHidden = false
  ) => {
    await api.addCustomGenre(cat, name, isHidden);
    setGenresByCategory((prev) => {
      const existing =
        prev[cat] ??
        getCategoryConfig(cat).presetGenres.map((n) => ({
          name: n,
          isHidden: false,
        }));
      if (existing.some((g) => g.name === name)) return prev;
      return { ...prev, [cat]: [...existing, { name, isHidden }] };
    });
  };

  const handleToggleGenreHidden = async (
    cat: CategoryId,
    name: string,
    isHidden: boolean
  ) => {
    const next = await api.toggleGenreHidden(cat, name, isHidden);
    setItems(next.items);
    setGenresByCategory(next.genresByCategory);
    flash(isHidden ? `已将「${name}」设为隐藏标签` : `已取消「${name}」隐藏状态`);
  };

  const handleRenameGenre = async (
    cat: CategoryId,
    oldName: string,
    newName: string
  ) => {
    const next = await api.renameGenre(cat, oldName, newName);
    setItems(next.items);
    setGenresByCategory(next.genresByCategory);
    if (activeGenre === oldName) setActiveGenre(newName);
    flash(`已将题材「${oldName}」修改为「${newName}」并同步作品`);
  };

  const handleDeleteGenre = async (cat: CategoryId, name: string) => {
    const next = await api.deleteGenre(cat, name);
    setItems(next.items);
    setGenresByCategory(next.genresByCategory);
    if (activeGenre === name) setActiveGenre("全部题材");
    flash(`已删除题材「${name}」并同步移除`);
  };

  // Export & Import
  const downloadTextFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = (includeHidden: boolean) => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const list = includeHidden ? items : items.filter((i) => !i.isHidden);
    downloadTextFile(
      buildListCsv(list),
      `ShelfLog-清单-${dateStr}.csv`,
      "text/csv;charset=utf-8"
    );
    flash(`已导出 CSV 清单（${list.length} 条）`);
  };

  const handleExportMarkdown = (includeHidden: boolean) => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const list = includeHidden ? items : items.filter((i) => !i.isHidden);
    downloadTextFile(
      buildListMarkdown(list),
      `ShelfLog-清单-${dateStr}.md`,
      "text/markdown;charset=utf-8"
    );
    flash(`已导出 Markdown 清单（${list.length} 条）`);
  };

  const handleExportJson = async (includeHidden: boolean) => {
    try {
      const json = await api.exportBackupJson(includeHidden);
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        json,
        `shelflog-backup-${dateStr}.json`,
        "application/json;charset=utf-8"
      );
      flash("已导出完整 JSON 备份（含封面）");
    } catch (err) {
      flash(`导出失败：${String(err)}`);
    }
  };

  const handleImportFile = async (file: File, mode: ImportMode) => {
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      let next;
      if (lower.endsWith(".csv")) {
        const parsed = parseListCsv(text);
        next = await api.importItemsBatch(parsed.items, parsed.doneCounts, mode);
      } else {
        next = await api.importBackupJson(text, mode);
      }
      setItems(next.items);
      setGenresByCategory(next.genresByCategory);
      flash(
        mode === "overwrite"
          ? `已回溯还原，共 ${next.items.length} 条记录`
          : `已合并导入，当前共 ${next.items.length} 条记录`
      );
    } catch (err) {
      flash(`导入失败：${String(err)}`);
    }
  };

  const defaultExportIncludeHidden =
    settings.exportHiddenPolicy === "always"
      ? true
      : settings.exportHiddenPolicy === "never"
      ? false
      : showHidden;

  const containerWidthClass =
    viewPref.columns > 1 || viewPref.mode === "poster"
      ? "max-w-6xl"
      : "max-w-4xl";

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className={`${containerWidthClass} mx-auto space-y-4 transition-all`}>
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              ShelfLog · 个人记录本
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              点击封面或标题查看详情 · 单击图形切换已读
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {statusMsg && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400 mr-1">
                {statusMsg}
              </span>
            )}
            <button
              type="button"
              onClick={cycleTheme}
              title={`切换主题（当前：${
                themeMode === "system"
                  ? "跟随系统"
                  : themeMode === "light"
                  ? "浅色"
                  : "深色"
              }）`}
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {themeMode === "system" ? (
                <Monitor className="w-3.5 h-3.5" />
              ) : themeMode === "light" ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTransferModalOpen(true)}
              title="导出 CSV / Markdown 清单或导入回溯"
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              清单 / 备份
            </button>
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              title="打开设置（外观、搜图引擎、快捷键、存储目录）"
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              设置
            </button>
            <UpdateButton
              autoCheckOnStart={settings.autoCheckUpdateOnStart}
              onNotify={flash}
            />
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setModalOpen(true);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-xs font-medium hover:opacity-90 transition cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              新建记录
            </button>
          </div>
        </header>

        {/* Primary Categories + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-1 sm:pb-0">
            {CATEGORIES.map((c) => {
              const active = c.id === activeCat;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setActiveCat(c.id);
                    setActiveGenre("全部题材");
                    setSerialFilter("all");
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
            {showHidden && (
              <div className="inline-flex items-center gap-1 ml-1 pl-2 border-l border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setOnlyHidden((v) => !v)}
                  title="仅查看当前分类下的隐藏记录"
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition ${
                    onlyHidden
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "border border-dashed border-zinc-400 dark:border-zinc-600 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  {onlyHidden ? "仅看隐藏" : "已显示隐藏"}
                </button>
              </div>
            )}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索名称、题材或备注..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-300"
            />
          </div>
        </div>

        {/* Sub-category Bar & Cross-format Genre Bar */}
        <div className="space-y-2">
          {catConfig.hasSub && catConfig.subCategories && (
            <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap">
              <span className="text-xs text-zinc-500 dark:text-zinc-400 mr-1">
                形式：
              </span>
              {catConfig.subCategories.map((sub) => {
                const active = sub === activeSubCat;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setActiveSubCat(sub)}
                    className={`px-2.5 py-1 rounded-md text-xs transition cursor-pointer ${
                      active
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                        : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 mr-1">
              题材：
            </span>
            <button
              type="button"
              onClick={() => setActiveGenre("全部题材")}
              className={`px-2.5 py-1 rounded-md text-xs transition cursor-pointer ${
                activeGenre === "全部题材"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                  : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
              }`}
            >
              全部题材
            </button>
            {visibleFilterGenres.map((g) => {
              const active = g.name === activeGenre;
              return (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => setActiveGenre(g.name)}
                  className={`px-2.5 py-1 rounded-md text-xs transition cursor-pointer inline-flex items-center gap-1 ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                      : g.isHidden
                      ? "bg-white dark:bg-zinc-900 text-zinc-500 border border-dashed border-zinc-400 dark:border-zinc-600 hover:text-zinc-900 dark:hover:text-zinc-100"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {g.isHidden && <EyeOff className="w-2.5 h-2.5" />}
                  {g.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setGenreModalOpen(true)}
              title="新增、重命名、隐藏或删除题材标签"
              className="px-2 py-1 rounded-md text-xs border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer ml-1 shrink-0"
            >
              <Settings2 className="w-3 h-3" />
              管理题材
            </button>
          </div>
        </div>

        {/* Status Filter, Serial Filter, Sort & View Mode / Columns Bar */}
        <div className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-zinc-800 dark:text-zinc-200 mr-1">
                进度：
              </span>
              {(
                [
                  { id: "all", label: "全部", progress: null },
                  { id: "unread", label: "未读", progress: 0 },
                  { id: "in_progress", label: "进行中", progress: 0.5 },
                  { id: "done", label: "已读", progress: 1 },
                ] as const
              ).map((opt) => {
                const active = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-2 py-0.5 rounded-md inline-flex items-center gap-1.5 transition cursor-pointer ${
                      active
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                        : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    {opt.progress !== null && (
                      <ProgressCircle progress={opt.progress} size={13} />
                    )}
                    {opt.label}
                  </button>
                );
              })}

              {catConfig.supportsSerialStatus && (
                <>
                  <span className="mx-1 text-zinc-300 dark:text-zinc-700">|</span>
                  <span className="font-medium text-zinc-800 dark:text-zinc-200 mr-1">
                    连载：
                  </span>
                  <button
                    type="button"
                    onClick={() => setSerialFilter("all")}
                    className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                      serialFilter === "all"
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                        : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    全部
                  </button>
                  {SERIAL_STATUS_OPTIONS.map((opt) => {
                    const active = serialFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSerialFilter(opt.id)}
                        className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                          active
                            ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                            : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Sort Controls */}
              <div className="inline-flex items-center gap-1">
                <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400" />
                <select
                  value={sortPref.sortBy}
                  onChange={(e) => {
                    const nextBy = e.target.value as SortBy;
                    setSortPref((prev) => ({
                      sortBy: nextBy,
                      sortDir: nextBy === "alpha" ? "asc" : prev.sortDir,
                    }));
                  }}
                  className="px-2 py-0.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  <option value="default">按时间</option>
                  <option value="alpha">按首字母</option>
                  <option value="progress">按进度%</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setSortPref((prev) => ({
                      ...prev,
                      sortDir: prev.sortDir === "asc" ? "desc" : "asc",
                    }))
                  }
                  className="px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer text-zinc-700 dark:text-zinc-300"
                >
                  {sortPref.sortDir === "asc" ? (
                    <>
                      <ArrowUp className="w-3 h-3" />
                      升序
                    </>
                  ) : (
                    <>
                      <ArrowDown className="w-3 h-3" />
                      降序
                    </>
                  )}
                </button>
              </div>

              <span className="text-zinc-300 dark:text-zinc-700">|</span>

              {/* View Mode Switcher */}
              <div className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-50 dark:bg-zinc-950">
                {(
                  [
                    { id: "compact", label: "小图", icon: List },
                    { id: "poster", label: "大图", icon: LayoutGrid },
                    { id: "title", label: "纯标题", icon: AlignJustify },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = viewPref.mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const suggestedCols =
                          m.id === "poster" && viewPref.columns === 1
                            ? 4
                            : m.id === "compact" && viewPref.columns > 2
                            ? 1
                            : viewPref.columns;
                        updateCategoryView(activeCat, {
                          mode: m.id,
                          columns: suggestedCols,
                        });
                      }}
                      title={`切换为${m.label}视图`}
                      className={`px-2 py-0.5 inline-flex items-center gap-1 cursor-pointer transition ${
                        active
                          ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {/* Columns Selector (1, 2, or custom 1-6) */}
              <div className="inline-flex items-center gap-1">
                <span className="text-[11px] text-zinc-400">并排:</span>
                {[1, 2].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => updateCategoryView(activeCat, { columns: n })}
                    className={`w-5 h-5 rounded text-[11px] cursor-pointer transition ${
                      viewPref.columns === n
                        ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                        : "border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <select
                  value={viewPref.columns}
                  onChange={(e) =>
                    updateCategoryView(activeCat, {
                      columns: Math.min(6, Math.max(1, parseInt(e.target.value, 10) || 1)),
                    })
                  }
                  title="自定义每排显示作品数量（1-6 列）"
                  className="px-1.5 py-0.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-[11px] cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} 列
                    </option>
                  ))}
                </select>
              </div>

              <span className="text-[11px] tabular-nums">
                共 {filteredItems.length} 条
              </span>
            </div>
          </div>
        </div>

        {/* Records Grid / List */}
        {loading ? (
          <div className="text-center py-12 text-xs text-zinc-500">加载中...</div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-12 text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
            当前筛选条件下暂无记录，点击右上角「+ 新建记录」开始记录。
          </div>
        ) : (
          <div
            className="grid gap-2.5"
            style={{
              gridTemplateColumns: `repeat(${viewPref.columns}, minmax(0, 1fr))`,
            }}
          >
            {filteredItems.map((item) => (
              <RecordCard
                key={item.id}
                item={item}
                viewMode={viewPref.mode}
                showHidden={showHidden}
                hiddenGenreNames={hiddenGenreNames}
                showProgressPct={settings.showProgressPct}
                showSerialBadge={settings.showSerialBadge}
                showCardNote={settings.showCardNote}
                defaultBatchAdd={settings.defaultBatchAdd}
                defaultBatchDelete={settings.defaultBatchDelete}
                confirmDestructiveDelete={settings.confirmDestructiveDelete}
                expanded={!!expandedItems[item.id]}
                onOpenDetail={(target) => setDetailItemId(target.id)}
                onToggleExpand={() =>
                  setExpandedItems((prev) => ({
                    ...prev,
                    [item.id]: !prev[item.id],
                  }))
                }
                onEditItem={(target) => {
                  setEditingItem(target);
                  setModalOpen(true);
                }}
                onUpdateSerialStatus={(id, status) =>
                  void handleUpdateSerialStatus(id, status)
                }
                onDeleteItem={(id) => void handleDeleteItem(id)}
                onToggleItemDone={(id, done) => void handleToggleItemDone(id, done)}
                onAddGroup={(id, name) => void handleAddGroup(id, name)}
                onDeleteGroup={(gid) => void handleDeleteGroup(gid)}
                onBatchDeleteGroups={(id, gids) =>
                  void handleBatchDeleteGroups(id, gids)
                }
                onRenameGroup={(gid, name) => void handleRenameGroup(gid, name)}
                onToggleGroupDone={(gid, done) =>
                  void handleToggleGroupDone(gid, done)
                }
                onAddUnit={(gid, name) => void handleAddUnit(gid, name)}
                onBatchAddUnits={(gid, names) =>
                  void handleBatchAddUnits(gid, names)
                }
                onDeleteUnit={(uid) => void handleDeleteUnit(uid)}
                onBatchDeleteUnits={(uids) => void handleBatchDeleteUnits(uids)}
                onRenameUnit={(uid, name) => void handleRenameUnit(uid, name)}
                onToggleUnitDone={(uid, done) =>
                  void handleToggleUnitDone(uid, done)
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* Modals */}
      <DetailModal
        item={detailItem}
        hiddenGenreNames={hiddenGenreNames}
        showHidden={showHidden}
        defaultUnitsLayout={settings.detailUnitsLayout}
        defaultBatchAdd={settings.defaultBatchAdd}
        defaultBatchDelete={settings.defaultBatchDelete}
        confirmDestructiveDelete={settings.confirmDestructiveDelete}
        onClose={() => setDetailItemId(null)}
        onEditItem={(target) => {
          setEditingItem(target);
          setModalOpen(true);
        }}
        onDeleteItem={(id) => void handleDeleteItem(id)}
        onRenameItem={(id, title) => void handleRenameItem(id, title)}
        onUpdateNote={(id, note) => void handleUpdateNote(id, note)}
        onUpdateSerialStatus={(id, status) =>
          void handleUpdateSerialStatus(id, status)
        }
        onToggleItemDone={(id, done) => void handleToggleItemDone(id, done)}
        onPreviewCover={(src, alt) => setPreviewCover({ src, alt })}
        onAddGroup={(id, name) => void handleAddGroup(id, name)}
        onDeleteGroup={(gid) => void handleDeleteGroup(gid)}
        onRenameGroup={(gid, name) => void handleRenameGroup(gid, name)}
        onToggleGroupDone={(gid, done) => void handleToggleGroupDone(gid, done)}
        onAddUnit={(gid, name) => void handleAddUnit(gid, name)}
        onBatchAddUnits={(gid, names) => void handleBatchAddUnits(gid, names)}
        onDeleteUnit={(uid) => void handleDeleteUnit(uid)}
        onBatchDeleteUnits={(uids) => void handleBatchDeleteUnits(uids)}
        onRenameUnit={(uid, name) => void handleRenameUnit(uid, name)}
        onToggleUnitDone={(uid, done) => void handleToggleUnitDone(uid, done)}
      />

      <ItemModal
        open={modalOpen}
        defaultCategory={activeCat}
        defaultHidden={showHidden && onlyHidden}
        showHiddenGlobal={showHidden}
        editingItem={editingItem}
        existingItems={items}
        genresByCategory={genresByCategory}
        defaultSearchEngine={settings.defaultSearchEngine}
        searchQueryTemplate={settings.searchQueryTemplate}
        customSearchEngines={settings.customSearchEngines}
        googleApiKey={settings.googleApiKey}
        googleCx={settings.googleCx}
        defaultMetadataSource={settings.defaultMetadataSource}
        tmdbApiKey={settings.tmdbApiKey}
        bangumiToken={settings.bangumiToken}
        allowNsfwMetadata={settings.allowNsfwMetadata}
        blurNsfwPreview={settings.blurNsfwPreview}
        onClose={() => setModalOpen(false)}
        onAddCustomGenre={handleAddCustomGenre}
        onCreate={handleCreate}
        onUpdate={handleUpdate}
      />

      <GenreManagerModal
        open={genreModalOpen}
        category={activeCat}
        genres={managedCatGenres}
        items={items}
        onClose={() => setGenreModalOpen(false)}
        onAdd={handleAddCustomGenre}
        onToggleHidden={handleToggleGenreHidden}
        onRename={handleRenameGenre}
        onDelete={handleDeleteGenre}
      />

      <ListTransferModal
        open={transferModalOpen}
        totalCount={items.length}
        visibleCount={items.filter((i) => !i.isHidden).length}
        defaultIncludeHidden={defaultExportIncludeHidden}
        onClose={() => setTransferModalOpen(false)}
        onExportCsv={handleExportCsv}
        onExportMarkdown={handleExportMarkdown}
        onExportJson={handleExportJson}
        onImportFile={handleImportFile}
      />

      <SettingsModal
        open={settingsModalOpen}
        appVersion={APP_VERSION}
        themeMode={themeMode}
        dataDir={dataDir}
        settings={settings}
        onClose={() => setSettingsModalOpen(false)}
        onSetThemeMode={setThemeMode}
        onUpdateSettings={updateSettings}
        onResetAllSettings={resetAllSettings}
        onChangeDataDir={handleChangeDataDir}
        onOpenDataDir={handleOpenDataDir}
        onNotify={flash}
      />

      {previewCover && (
        <div
          onClick={() => setPreviewCover(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-6 cursor-zoom-out"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-md max-h-[85vh] flex flex-col items-center gap-2"
          >
            <button
              type="button"
              onClick={() => setPreviewCover(null)}
              className="self-end p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
              title="关闭预览"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewCover.src}
              alt={previewCover.alt}
              className="max-h-[75vh] w-auto rounded-lg shadow-2xl border border-zinc-700 object-contain"
            />
            <span className="text-xs text-zinc-200">{previewCover.alt}</span>
          </div>
        </div>
      )}
    </div>
  );
}
