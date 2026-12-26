import { useEffect, useState } from "react";
import { ExternalLink, Eye, EyeOff, Globe, Link2, Loader2, Plus, Search, Trash2, X } from "lucide-react";
import {
  CATEGORIES,
  SERIAL_STATUS_OPTIONS,
  getCategoryConfig,
  type CategoryId,
  type SerialStatus,
} from "../config/categories";
import {
  BUILTIN_SEARCH_ENGINES,
  type CustomSearchEngine,
} from "../hooks/useSettings";
import { api } from "../services/api";
import type {
  CoverSearchResult,
  CreateItemPayload,
  GenreItem,
  RecordItem,
  UpdateItemPayload,
} from "../types/record";

interface ItemModalProps {
  open: boolean;
  defaultCategory: CategoryId;
  defaultHidden: boolean;
  showHiddenGlobal: boolean;
  editingItem: RecordItem | null;
  genresByCategory: Record<string, GenreItem[]>;
  defaultSearchEngine: string;
  searchQueryTemplate: string;
  customSearchEngines: CustomSearchEngine[];
  googleApiKey: string;
  googleCx: string;
  onClose: () => void;
  onAddCustomGenre: (category: CategoryId, name: string, isHidden: boolean) => Promise<void>;
  onCreate: (payload: CreateItemPayload) => Promise<void>;
  onUpdate: (payload: UpdateItemPayload) => Promise<void>;
}

export function ItemModal({
  open,
  defaultCategory,
  defaultHidden,
  showHiddenGlobal,
  editingItem,
  genresByCategory,
  defaultSearchEngine,
  searchQueryTemplate,
  customSearchEngines,
  googleApiKey,
  googleCx,
  onClose,
  onAddCustomGenre,
  onCreate,
  onUpdate,
}: ItemModalProps) {
  const [category, setCategory] = useState<CategoryId>(defaultCategory);
  const [subCategory, setSubCategory] = useState("电视剧");
  const [title, setTitle] = useState("");
  const [groupCount, setGroupCount] = useState("1");
  const [unitCount, setUnitCount] = useState("");
  const [groupName, setGroupName] = useState("");
  const [unitName, setUnitName] = useState("");
  const [duration, setDuration] = useState("");
  const [note, setNote] = useState("");
  const [serialStatus, setSerialStatus] = useState<SerialStatus>("");
  const [isHidden, setIsHidden] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [showHiddenGenres, setShowHiddenGenres] = useState(false);
  const [customGenreInput, setCustomGenreInput] = useState("");
  const [customGenreHidden, setCustomGenreHidden] = useState(false);
  const [coverDataUrl, setCoverDataUrl] = useState<string>("");
  const [coverTouched, setCoverTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Online cover search & URL import
  const [showCoverSearch, setShowCoverSearch] = useState(false);
  const [selectedEngineId, setSelectedEngineId] = useState(defaultSearchEngine);
  const [coverQuery, setCoverQuery] = useState("");
  const [searchingCovers, setSearchingCovers] = useState(false);
  const [coverResults, setCoverResults] = useState<CoverSearchResult[]>([]);
  const [downloadingUrl, setDownloadingUrl] = useState<string | null>(null);
  const [coverUrlInput, setCoverUrlInput] = useState("");
  const [coverNotice, setCoverNotice] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setCustomGenreInput("");
    setCustomGenreHidden(false);
    setShowHiddenGenres(showHiddenGlobal);
    setSelectedEngineId(defaultSearchEngine);
    setCoverTouched(false);
    setShowCoverSearch(false);
    setCoverResults([]);
    setCoverUrlInput("");
    setCoverNotice("");

    if (editingItem) {
      setCategory(editingItem.category);
      setSubCategory(editingItem.subCategory || "电视剧");
      setTitle(editingItem.title);
      setDuration(editingItem.duration);
      setNote(editingItem.note || "");
      setSerialStatus(editingItem.serialStatus || "");
      setIsHidden(editingItem.isHidden);
      setSelectedGenres(editingItem.genres);
      setCoverDataUrl(editingItem.coverDataUrl || "");
      setCoverQuery(editingItem.title);
    } else {
      setCategory(defaultCategory);
      setSubCategory("电视剧");
      setTitle("");
      setGroupCount("1");
      setUnitCount("");
      setGroupName("");
      setUnitName("");
      setDuration("");
      setNote("");
      setSerialStatus("");
      setIsHidden(defaultHidden);
      setSelectedGenres([]);
      setCoverDataUrl("");
      setCoverQuery("");
    }
  }, [open, defaultCategory, defaultHidden, showHiddenGlobal, defaultSearchEngine, editingItem]);

  if (!open) return null;

  const catConfig = getCategoryConfig(category);
  const managedGenres: GenreItem[] =
    genresByCategory[category] ??
    catConfig.presetGenres.map((name) => ({ name, isHidden: false }));
  const hiddenGenreCount = managedGenres.filter((g) => g.isHidden).length;
  const hiddenGenreSet = new Set(
    managedGenres.filter((g) => g.isHidden).map((g) => g.name)
  );
  const visibleGenreItems: GenreItem[] = [
    ...managedGenres.filter((g) => !g.isHidden || showHiddenGenres),
    ...selectedGenres
      .filter((name) => !managedGenres.some((g) => g.name === name))
      .map((name) => ({ name, isHidden: false })),
  ];
  const hasPickedHiddenGenre = selectedGenres.some((g) => hiddenGenreSet.has(g));

  const allSearchEngines = [
    ...BUILTIN_SEARCH_ENGINES.map((e) => ({ id: e.id, name: e.name })),
    ...customSearchEngines.map((e) => ({ id: e.id, name: `${e.name}（自定义）` })),
  ];

  const toggleGenre = (g: string) => {
    setSelectedGenres((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
  };

  const handleAddCustomGenre = async () => {
    const trimmed = customGenreInput.trim();
    if (!trimmed) return;
    await onAddCustomGenre(category, trimmed, showHiddenGenres && customGenreHidden);
    if (!selectedGenres.includes(trimmed)) {
      setSelectedGenres((prev) => [...prev, trimmed]);
    }
    setCustomGenreInput("");
  };

  const readFileToCover = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverDataUrl(reader.result);
        setCoverTouched(true);
        setCoverNotice("已导入封面图片");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readFileToCover(file);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          readFileToCover(file);
          return;
        }
      }
    }
  };

  const handleSearchCovers = async () => {
    const rawTitle = coverQuery.trim() || title.trim();
    if (!rawTitle) {
      setCoverNotice("请先输入作品名称或搜索关键词");
      return;
    }
    setCoverQuery(rawTitle);
    setSearchingCovers(true);
    setCoverNotice("");
    try {
      const customEngine = customSearchEngines.find((e) => e.id === selectedEngineId);
      const needsTemplate =
        selectedEngineId === "bing_cn" ||
        selectedEngineId === "bing_global" ||
        selectedEngineId === "google_cse";
      const finalQuery = needsTemplate
        ? (searchQueryTemplate || "{title}").replace("{title}", rawTitle)
        : rawTitle;
      const results = await api.searchCoverImages(
        finalQuery,
        selectedEngineId,
        customEngine?.urlTemplate,
        googleApiKey,
        googleCx
      );
      setCoverResults(results);
      if (results.length === 0) {
        setCoverNotice("未搜到匹配封面，可切换上方搜索引擎或直接 Ctrl+V 粘贴图片");
      }
    } catch (err) {
      setCoverNotice(String(err));
    } finally {
      setSearchingCovers(false);
    }
  };

  const handlePickRemoteCover = async (url: string, fallbackUrl?: string) => {
    setDownloadingUrl(url);
    setCoverNotice("");
    try {
      let dataUrl: string;
      try {
        dataUrl = await api.fetchCoverDataUrl(url);
      } catch (firstErr) {
        if (fallbackUrl && fallbackUrl !== url) {
          dataUrl = await api.fetchCoverDataUrl(fallbackUrl);
        } else {
          throw firstErr;
        }
      }
      setCoverDataUrl(dataUrl);
      setCoverTouched(true);
      setShowCoverSearch(false);
      setCoverNotice("已下载并保存到本地封面");
    } catch (err) {
      setCoverNotice(`导入失败：${String(err)}`);
    } finally {
      setDownloadingUrl(null);
    }
  };

  const handleImportCoverUrl = async () => {
    const u = coverUrlInput.trim();
    if (!u) return;
    await handlePickRemoteCover(u);
    setCoverUrlInput("");
  };

  const handleOpenGoogleInBrowser = async () => {
    const raw = coverQuery.trim() || title.trim();
    if (!raw) {
      setCoverNotice("请先输入作品名称或搜索关键词");
      return;
    }
    const url = `https://www.google.com/search?q=${encodeURIComponent(raw)}&udm=2`;
    try {
      await api.openExternalUrl(url);
      setCoverNotice("已在浏览器打开 Google 搜图，右键「复制图片」后回到此窗口按 Ctrl+V 即可导入");
    } catch (err) {
      setCoverNotice(String(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("请填写名称");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      if (editingItem) {
        await onUpdate({
          id: editingItem.id,
          category,
          subCategory: catConfig.hasSub ? subCategory : "",
          title: trimmedTitle,
          duration: duration.trim(),
          note: note.trim(),
          serialStatus: catConfig.supportsSerialStatus ? serialStatus : "",
          isHidden,
          genres: selectedGenres,
          coverDataUrl: coverTouched ? coverDataUrl : null,
        });
      } else {
        const gCount = Math.max(1, parseInt(groupCount || "1", 10) || 1);
        const uCount =
          unitCount.trim() === ""
            ? 0
            : Math.max(0, parseInt(unitCount, 10) || 0);
        const trimmedGName = groupName.trim();
        const trimmedUName = unitName.trim();

        const groups = Array.from({ length: gCount }, (_, gi) => {
          const gNum = gi + 1;
          const units = Array.from({ length: uCount }, (_, ui) => {
            const uNum = ui + 1;
            return trimmedUName
              ? `${trimmedUName} ${uNum}`
              : `第 ${uNum} ${catConfig.itemUnit}`;
          });
          return {
            name: trimmedGName
              ? gCount > 1
                ? `${trimmedGName} ${gNum}`
                : trimmedGName
              : `第 ${gNum} ${catConfig.groupUnit}`,
            units,
          };
        });

        await onCreate({
          category,
          subCategory: catConfig.hasSub ? subCategory : "",
          title: trimmedTitle,
          duration: duration.trim(),
          note: note.trim(),
          serialStatus: catConfig.supportsSerialStatus ? serialStatus : "",
          isHidden,
          genres: selectedGenres,
          coverDataUrl,
          groups,
        });
      }
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onPaste={handlePaste}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">
            {editingItem ? "编辑记录信息" : "新建记录"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 space-y-3.5 text-xs max-h-[84vh] overflow-y-auto"
        >
          {error && (
            <div className="px-3 py-2 rounded-md bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Category + Sub-category */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                记录类型 <span className="text-red-500">*</span>
              </label>
              <select
                value={category}
                onChange={(e) => {
                  const next = e.target.value as CategoryId;
                  setCategory(next);
                  if (!editingItem) setSelectedGenres([]);
                }}
                className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {catConfig.hasSub && (
              <div>
                <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                  影视分类
                </label>
                <select
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                >
                  {(catConfig.subCategories ?? [])
                    .filter((s) => s !== "全部")
                    .map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {/* Title */}
          <div>
            <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
              {catConfig.label}名称 <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={catConfig.placeholders.title}
              className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-300"
            />
          </div>

          {/* Season/Group & Episode/Unit counts (only on Create) */}
          {!editingItem && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                    {catConfig.groupUnit}数（必填）{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={groupCount}
                    onChange={(e) => setGroupCount(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                    每{catConfig.groupUnit}
                    {catConfig.itemUnit}数（选填，留空可后续再加）
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={unitCount}
                    onChange={(e) => setUnitCount(e.target.value)}
                    placeholder={catConfig.placeholders.unitCount}
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                    {catConfig.groupUnit}名（选填）
                  </label>
                  <input
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder={catConfig.placeholders.groupName}
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                    {catConfig.itemUnit}名前缀（选填）
                  </label>
                  <input
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    placeholder={catConfig.placeholders.unitName}
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
              </div>
            </>
          )}

          {/* Duration & Serial Status */}
          <div className={`grid gap-3 ${catConfig.supportsSerialStatus ? "grid-cols-2" : "grid-cols-1"}`}>
            <div>
              <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                {catConfig.placeholders.durationLabel}
              </label>
              <input
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder={catConfig.placeholders.duration}
                className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
              />
            </div>

            {catConfig.supportsSerialStatus && (
              <div>
                <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
                  连载状态（选填）
                </label>
                <select
                  value={serialStatus}
                  onChange={(e) => setSerialStatus(e.target.value as SerialStatus)}
                  className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                >
                  <option value="">未设置</option>
                  {SERIAL_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Hidden Record Toggle */}
          <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isHidden}
              onChange={(e) => setIsHidden(e.target.checked)}
              className="accent-zinc-900 dark:accent-zinc-100"
            />
            <EyeOff className="w-3.5 h-3.5 text-zinc-500" />
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              设为隐藏记录
            </span>
            <span className="text-[11px] text-zinc-400 ml-auto">
              仅按 Ctrl+Shift+H 后可见
            </span>
          </label>

          {/* Optional Note */}
          <div>
            <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
              备注 / 简评（选填）
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：观后感、错题原因、得分或看到第几分钟..."
              className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 resize-none"
            />
          </div>

          {/* Genre Picker + Hidden Genres Toggle + Custom Genre */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-zinc-500 dark:text-zinc-400">
                题材 / 标签（可多选，也可自己新增）
              </label>
              <button
                type="button"
                onClick={() => setShowHiddenGenres((v) => !v)}
                className={`px-2 py-0.5 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer transition ${
                  showHiddenGenres
                    ? "border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100 font-medium"
                    : "border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                {showHiddenGenres ? (
                  <Eye className="w-3 h-3" />
                ) : (
                  <EyeOff className="w-3 h-3" />
                )}
                {showHiddenGenres
                  ? "收起隐藏标签"
                  : `显示隐藏标签${hiddenGenreCount > 0 ? ` (${hiddenGenreCount})` : ""}`}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {visibleGenreItems.map((g) => {
                const active = selectedGenres.includes(g.name);
                return (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => toggleGenre(g.name)}
                    className={`px-2.5 py-1 rounded-md border transition cursor-pointer inline-flex items-center gap-1 ${
                      active
                        ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-medium"
                        : g.isHidden
                        ? "bg-zinc-50 dark:bg-zinc-950 text-zinc-500 border-dashed border-zinc-400 dark:border-zinc-600 hover:text-zinc-900 dark:hover:text-zinc-100"
                        : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    {g.isHidden && <EyeOff className="w-2.5 h-2.5" />}
                    {g.name}
                  </button>
                );
              })}
            </div>
            {hasPickedHiddenGenre && !isHidden && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-[11px] text-zinc-500">
                <span>已选隐藏标签，是否同时将此记录设为隐藏？</span>
                <button
                  type="button"
                  onClick={() => setIsHidden(true)}
                  className="text-zinc-900 dark:text-zinc-100 font-medium underline cursor-pointer shrink-0"
                >
                  设为隐藏记录
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customGenreInput}
                onChange={(e) => setCustomGenreInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddCustomGenre();
                  }
                }}
                placeholder={catConfig.placeholders.customGenre}
                className="flex-1 px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
              />
              {showHiddenGenres && (
                <label className="inline-flex items-center gap-1 text-[11px] text-zinc-500 cursor-pointer shrink-0 select-none">
                  <input
                    type="checkbox"
                    checked={customGenreHidden}
                    onChange={(e) => setCustomGenreHidden(e.target.checked)}
                    className="accent-zinc-900 dark:accent-zinc-100"
                  />
                  隐藏
                </label>
              )}
              <button
                type="button"
                onClick={() => void handleAddCustomGenre()}
                className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                新增题材
              </button>
            </div>
          </div>

          {/* Cover Upload + Online Search + URL / Ctrl+V Paste */}
          <div className="space-y-2 pt-1 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-2">
              <label className="text-zinc-500 dark:text-zinc-400">
                导入封面（支持本地选择、联网搜索、链接或 Ctrl+V 粘贴）
              </label>
              <button
                type="button"
                onClick={() => {
                  const next = !showCoverSearch;
                  setShowCoverSearch(next);
                  if (next && !coverQuery && title.trim()) {
                    setCoverQuery(title.trim());
                  }
                }}
                className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer shrink-0 font-medium"
              >
                <Globe className="w-3.5 h-3.5" />
                {showCoverSearch ? "收起搜图" : "联网搜封面"}
              </button>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <input
                type="file"
                accept="image/*"
                onChange={handleCoverChange}
                className="text-xs text-zinc-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border file:border-zinc-200 dark:file:border-zinc-800 file:bg-zinc-50 dark:file:bg-zinc-950 file:text-zinc-800 dark:file:text-zinc-200 file:text-xs cursor-pointer"
              />
              {coverDataUrl && (
                <div className="flex items-center gap-2">
                  <img
                    src={coverDataUrl}
                    alt="preview"
                    className="w-9 h-12 object-cover rounded border border-zinc-200 dark:border-zinc-800"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCoverDataUrl("");
                      setCoverTouched(true);
                    }}
                    title="移除封面"
                    className="p-1 text-zinc-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Online Search & Direct URL Panel */}
            {showCoverSearch && (
              <div className="p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-2">
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedEngineId}
                    onChange={(e) => setSelectedEngineId(e.target.value)}
                    title="选择搜图引擎（可在设置里自定义或导入）"
                    className="max-w-[135px] px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    {allSearchEngines.map((eng) => (
                      <option key={eng.id} value={eng.id}>
                        {eng.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={coverQuery}
                    onChange={(e) => setCoverQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearchCovers();
                      }
                    }}
                    placeholder="输入作品名搜索封面..."
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                  />
                  <button
                    type="button"
                    disabled={searchingCovers}
                    onClick={() => void handleSearchCovers()}
                    className="px-2.5 py-1 rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {searchingCovers ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    搜索
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <input
                    type="url"
                    value={coverUrlInput}
                    onChange={(e) => setCoverUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleImportCoverUrl();
                      }
                    }}
                    placeholder="或直接粘贴图片链接 (https://...)"
                    className="flex-1 px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                  />
                  <button
                    type="button"
                    disabled={!!downloadingUrl || !coverUrlInput.trim()}
                    onClick={() => void handleImportCoverUrl()}
                    className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    导入链接
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenGoogleInBrowser()}
                    title="在浏览器打开 Google 搜图，右键复制图片后回来 Ctrl+V 粘贴"
                    className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Google 搜图
                  </button>
                </div>

                {coverResults.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto pt-1">
                    {coverResults.map((img) => {
                      const isDownloading = downloadingUrl === img.fullUrl;
                      return (
                        <button
                          key={img.thumbUrl}
                          type="button"
                          disabled={!!downloadingUrl}
                          onClick={() =>
                            void handlePickRemoteCover(img.fullUrl, img.thumbUrl)
                          }
                          title={img.title || "点击导入为封面"}
                          className="relative aspect-[3/4] rounded-md overflow-hidden border border-zinc-200 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-zinc-100 cursor-pointer bg-zinc-200 dark:bg-zinc-800"
                        >
                          <img
                            src={img.thumbUrl}
                            alt={img.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          {isDownloading && (
                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white">
                              <Loader2 className="w-4 h-4 animate-spin" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {coverNotice && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {coverNotice}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium cursor-pointer disabled:opacity-50"
            >
              {submitting ? "保存中..." : editingItem ? "保存修改" : "保存并添加"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
