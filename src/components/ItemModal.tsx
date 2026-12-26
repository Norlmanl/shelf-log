import { useEffect, useState } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import {
  CATEGORIES,
  SERIAL_STATUS_OPTIONS,
  getCategoryConfig,
  type CategoryId,
  type SerialStatus,
} from "../config/categories";
import type {
  CreateItemPayload,
  RecordItem,
  UpdateItemPayload,
} from "../types/record";

interface ItemModalProps {
  open: boolean;
  defaultCategory: CategoryId;
  showHidden: boolean;
  editingItem: RecordItem | null;
  customGenres: Record<string, string[]>;
  onClose: () => void;
  onAddCustomGenre: (category: CategoryId, name: string) => Promise<void>;
  onCreate: (payload: CreateItemPayload) => Promise<void>;
  onUpdate: (payload: UpdateItemPayload) => Promise<void>;
}

export function ItemModal({
  open,
  defaultCategory,
  showHidden,
  editingItem,
  customGenres,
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
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [customGenreInput, setCustomGenreInput] = useState("");
  const [coverDataUrl, setCoverDataUrl] = useState<string>("");
  const [coverTouched, setCoverTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setCustomGenreInput("");
    setCoverTouched(false);

    if (editingItem) {
      setCategory(editingItem.category);
      setSubCategory(editingItem.subCategory || "电视剧");
      setTitle(editingItem.title);
      setDuration(editingItem.duration);
      setNote(editingItem.note || "");
      setSerialStatus(editingItem.serialStatus || "");
      setSelectedGenres(editingItem.genres);
      setCoverDataUrl(editingItem.coverDataUrl || "");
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
      setSelectedGenres([]);
      setCoverDataUrl("");
    }
  }, [open, defaultCategory, editingItem]);

  if (!open) return null;

  const catConfig = getCategoryConfig(category);
  const availableGenres = Array.from(
    new Set([
      ...catConfig.presetGenres,
      ...(customGenres[category] ?? []),
      ...selectedGenres,
    ])
  );

  const toggleGenre = (g: string) => {
    setSelectedGenres((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
  };

  const handleAddCustomGenre = async () => {
    const trimmed = customGenreInput.trim();
    if (!trimmed) return;
    await onAddCustomGenre(category, trimmed);
    if (!selectedGenres.includes(trimmed)) {
      setSelectedGenres((prev) => [...prev, trimmed]);
    }
    setCustomGenreInput("");
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCoverDataUrl(reader.result);
        setCoverTouched(true);
      }
    };
    reader.readAsDataURL(file);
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
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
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
          className="p-4 space-y-3.5 text-xs max-h-[82vh] overflow-y-auto"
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
                {CATEGORIES.filter((c) => !c.isHidden || showHidden || c.id === category).map((c) => (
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

          {/* Genre Picker + Custom Genre */}
          <div className="space-y-2">
            <label className="block text-zinc-500 dark:text-zinc-400">
              题材 / 标签（可多选，也可自己新增）
            </label>
            <div className="flex flex-wrap gap-1.5">
              {availableGenres.map((g) => {
                const active = selectedGenres.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => toggleGenre(g)}
                    className={`px-2.5 py-1 rounded-md border transition cursor-pointer ${
                      active
                        ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-medium"
                        : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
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
              <button
                type="button"
                onClick={() => void handleAddCustomGenre()}
                className="px-3 py-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                新增题材
              </button>
            </div>
          </div>

          {/* Cover Upload */}
          <div>
            <label className="block text-zinc-500 dark:text-zinc-400 mb-1">
              导入封面（选填，无图将显示默认占位框）
            </label>
            <div className="flex items-center gap-3">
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
