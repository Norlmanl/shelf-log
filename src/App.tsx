import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  EyeOff,
  FileSpreadsheet,
  FolderOpen,
  Monitor,
  Moon,
  Plus,
  Search,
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
import { GenreManagerModal } from "./components/GenreManagerModal";
import { ItemModal } from "./components/ItemModal";
import {
  ListTransferModal,
  type ImportMode,
} from "./components/ListTransferModal";
import { ProgressCircle } from "./components/ProgressCircle";
import { RecordCard } from "./components/RecordCard";
import { UpdateButton } from "./components/UpdateButton";
import { useTheme } from "./hooks/useTheme";
import { api } from "./services/api";
import {
  getItemProgress,
  type CreateItemPayload,
  type RecordItem,
  type UpdateItemPayload,
} from "./types/record";
import {
  buildListCsv,
  buildListMarkdown,
  parseListCsv,
} from "./utils/listTransfer";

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
  const { mode: themeMode, cycleTheme } = useTheme();
  const [items, setItems] = useState<RecordItem[]>([]);
  const [genresByCategory, setGenresByCategory] = useState<Record<string, string[]>>({});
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
  const [previewCover, setPreviewCover] = useState<{ src: string; alt: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [genreModalOpen, setGenreModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RecordItem | null>(null);

  useEffect(() => {
    localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify(sortPref));
  }, [sortPref]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 3000);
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setShowHidden((prev) => {
          const next = !prev;
          if (!next) {
            setOnlyHidden(false);
            setModalOpen(false);
            flash("已隐藏隐私记录");
          } else {
            flash("已显示隐藏记录（再次按 Ctrl+Shift+H 隐藏）");
          }
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  const catConfig = getCategoryConfig(activeCat);

  const managedCatGenres = useMemo(
    () => genresByCategory[activeCat] ?? catConfig.presetGenres,
    [activeCat, catConfig.presetGenres, genresByCategory]
  );

  const availableGenres = useMemo(() => {
    const set = new Set<string>(managedCatGenres);
    items
      .filter((i) => i.category === activeCat && (showHidden || !i.isHidden))
      .forEach((i) => i.genres.forEach((g) => set.add(g)));
    return ["全部题材", ...Array.from(set)];
  }, [activeCat, managedCatGenres, items, showHidden]);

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
          item.genres.some((g) => g.toLowerCase().includes(q)) ||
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
  ]);

  const handleCreate = async (payload: CreateItemPayload) => {
    const created = await api.createItem(payload);
    setItems((prev) => [created, ...prev]);
    setActiveCat(payload.category);
    if (getCategoryConfig(payload.category).hasSub) setActiveSubCat("全部");
    setActiveGenre("全部题材");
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
            ? {
                ...g,
                isDone,
                units: g.units.map((u) => ({ ...u, isDone })),
              }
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

  const handleAddCustomGenre = async (cat: CategoryId, name: string) => {
    await api.addCustomGenre(cat, name);
    setGenresByCategory((prev) => {
      const existing = prev[cat] ?? getCategoryConfig(cat).presetGenres;
      if (existing.includes(name)) return prev;
      return { ...prev, [cat]: [...existing, name] };
    });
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
    const csv = buildListCsv(list);
    downloadTextFile(
      csv,
      `ShelfLog-清单-${dateStr}.csv`,
      "text/csv;charset=utf-8"
    );
    flash(`已导出 CSV 清单（${list.length} 条）`);
  };

  const handleExportMarkdown = (includeHidden: boolean) => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const list = includeHidden ? items : items.filter((i) => !i.isHidden);
    const md = buildListMarkdown(list);
    downloadTextFile(
      md,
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
        next = await api.importItemsBatch(
          parsed.items,
          parsed.doneCounts,
          mode
        );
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

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-4">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              ShelfLog · 个人记录本
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              纯本地记录 · 单击图形切换已读 · 双击季名/集名修改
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
              title={`当前主题：${
                themeMode === "system"
                  ? "跟随系统"
                  : themeMode === "light"
                  ? "浅色"
                  : "深色"
              }（点击切换）`}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {themeMode === "system" ? (
                <Monitor className="w-3.5 h-3.5" />
              ) : themeMode === "light" ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
              {themeMode === "system"
                ? "跟随系统"
                : themeMode === "light"
                ? "浅色"
                : "深色"}
            </button>
            <button
              type="button"
              onClick={() => void handleChangeDataDir()}
              title={
                dataDir
                  ? `当前数据目录：${dataDir}（点击更换，将自动创建 ShelfLogData 文件夹并迁移数据）`
                  : "选择软件数据存储文件夹"
              }
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              存储位置
            </button>
            <UpdateButton onNotify={flash} />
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
              placeholder="搜索名称或题材..."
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
            {availableGenres.map((genre) => {
              const active = genre === activeGenre;
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setActiveGenre(genre)}
                  className={`px-2.5 py-1 rounded-md text-xs transition cursor-pointer ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                  }`}
                >
                  {genre}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setGenreModalOpen(true)}
              title="重命名或删除题材标签（同步所有作品）"
              className="px-2 py-1 rounded-md text-xs border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer ml-1 shrink-0"
            >
              <Settings2 className="w-3 h-3" />
              管理题材
            </button>
          </div>
        </div>

        {/* Shape-only Status Filter, Serial Status Filter & Sort Bar */}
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

            <div className="flex items-center gap-1.5">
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
                title="选择排序方式"
              >
                <option value="default">按时间</option>
                <option value="alpha">按首字母</option>
                <option value="progress">按进度百分比</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setSortPref((prev) => ({
                    ...prev,
                    sortDir: prev.sortDir === "asc" ? "desc" : "asc",
                  }))
                }
                title={sortPref.sortDir === "asc" ? "当前：升序（点击切换降序）" : "当前：降序（点击切换升序）"}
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
              <span className="text-[11px] tabular-nums ml-1">
                共 {filteredItems.length} 条
              </span>
            </div>
          </div>
        </div>

        {/* List */}
        {loading ? (
          <div className="text-center py-12 text-xs text-zinc-500">加载中...</div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-12 text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
            当前筛选条件下暂无记录，点击右上角「+ 新建记录」开始记录。
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => (
              <RecordCard
                key={item.id}
                item={item}
                expanded={!!expandedItems[item.id]}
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
                onRenameItem={(id, title) => void handleRenameItem(id, title)}
                onUpdateSerialStatus={(id, status) =>
                  void handleUpdateSerialStatus(id, status)
                }
                onDeleteItem={(id) => void handleDeleteItem(id)}
                onPreviewCover={(src, alt) => setPreviewCover({ src, alt })}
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

      <ItemModal
        open={modalOpen}
        defaultCategory={activeCat}
        defaultHidden={showHidden && onlyHidden}
        editingItem={editingItem}
        genresByCategory={genresByCategory}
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
        onRename={handleRenameGenre}
        onDelete={handleDeleteGenre}
      />

      <ListTransferModal
        open={transferModalOpen}
        totalCount={items.length}
        visibleCount={items.filter((i) => !i.isHidden).length}
        defaultIncludeHidden={showHidden}
        onClose={() => setTransferModalOpen(false)}
        onExportCsv={handleExportCsv}
        onExportMarkdown={handleExportMarkdown}
        onExportJson={handleExportJson}
        onImportFile={handleImportFile}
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
