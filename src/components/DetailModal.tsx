import { useEffect, useState } from "react";
import {
  Check,
  EyeOff,
  ImageOff,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Slash,
  Trash2,
  X,
} from "lucide-react";
import {
  getCategoryConfig,
  getSerialStatusLabel,
  nextSerialStatus,
  type SerialStatus,
} from "../config/categories";
import type { DetailUnitsLayout } from "../hooks/useSettings";
import {
  getGroupProgress,
  getItemProgress,
  type RecordItem,
} from "../types/record";
import { ProgressCircle } from "./ProgressCircle";

interface DetailModalProps {
  item: RecordItem | null;
  hiddenGenreNames: Set<string>;
  showHidden: boolean;
  defaultUnitsLayout: DetailUnitsLayout;
  defaultBatchAdd: number;
  defaultBatchDelete: number;
  confirmDestructiveDelete: boolean;
  onClose: () => void;
  onEditItem: (item: RecordItem) => void;
  onDeleteItem: (itemId: string) => void;
  onRenameItem: (itemId: string, title: string) => void;
  onUpdateNote: (itemId: string, note: string) => void;
  onUpdateSerialStatus: (itemId: string, status: SerialStatus) => void;
  onToggleItemDone: (itemId: string, isDone: boolean) => void;
  onPreviewCover: (src: string, alt: string) => void;
  onAddGroup: (itemId: string, name: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onToggleGroupDone: (groupId: string, isDone: boolean) => void;
  onAddUnit: (groupId: string, name: string) => void;
  onBatchAddUnits: (groupId: string, names: string[]) => void;
  onDeleteUnit: (unitId: string) => void;
  onBatchDeleteUnits: (unitIds: string[]) => void;
  onRenameUnit: (unitId: string, name: string) => void;
  onToggleUnitDone: (unitId: string, isDone: boolean) => void;
}

export function DetailModal({
  item,
  hiddenGenreNames,
  showHidden,
  defaultUnitsLayout,
  defaultBatchAdd,
  defaultBatchDelete,
  confirmDestructiveDelete,
  onClose,
  onEditItem,
  onDeleteItem,
  onRenameItem,
  onUpdateNote,
  onUpdateSerialStatus,
  onToggleItemDone,
  onPreviewCover,
  onAddGroup,
  onDeleteGroup,
  onRenameGroup,
  onToggleGroupDone,
  onAddUnit,
  onBatchAddUnits,
  onDeleteUnit,
  onBatchDeleteUnits,
  onRenameUnit,
  onToggleUnitDone,
}: DetailModalProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [unitsLayout, setUnitsLayout] = useState<DetailUnitsLayout>(defaultUnitsLayout);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [batchAddOpen, setBatchAddOpen] = useState(false);
  const [batchAddCount, setBatchAddCount] = useState(String(defaultBatchAdd));
  const [batchDelOpen, setBatchDelOpen] = useState(false);
  const [batchDelCount, setBatchDelCount] = useState(String(defaultBatchDelete));

  useEffect(() => {
    setUnitsLayout(defaultUnitsLayout);
  }, [defaultUnitsLayout]);

  useEffect(() => {
    if (!item) return;
    setEditingTitle(false);
    setEditingNote(false);
    setEditingKey(null);
    setBatchAddOpen(false);
    setBatchDelOpen(false);
    if (!item.groups.some((g) => g.id === selectedGroupId)) {
      setSelectedGroupId(item.groups[0]?.id ?? "");
    }
  }, [item, selectedGroupId]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editingTitle && !editingNote && !editingKey) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, editingTitle, editingNote, editingKey, onClose]);

  if (!item) return null;

  const cat = getCategoryConfig(item.category);
  const progress = getItemProgress(item);
  const progressPct = Math.round(progress * 100);
  const serialLabel = getSerialStatusLabel(item.serialStatus);
  const activeGroup =
    item.groups.find((g) => g.id === selectedGroupId) ?? item.groups[0];

  const visibleGenres = item.genres.filter(
    (g) => showHidden || !hiddenGenreNames.has(g)
  );

  const commitTitle = () => {
    const val = titleDraft.trim() || item.title;
    setEditingTitle(false);
    if (val !== item.title) onRenameItem(item.id, val);
  };

  const commitNote = () => {
    setEditingNote(false);
    if (noteDraft.trim() !== (item.note || "").trim()) {
      onUpdateNote(item.id, noteDraft.trim());
    }
  };

  const commitSubEdit = (type: "group" | "unit", id: string, fallback: string) => {
    const val = editingText.trim() || fallback;
    setEditingKey(null);
    if (val === fallback) return;
    if (type === "group") onRenameGroup(id, val);
    else onRenameUnit(id, val);
  };

  const handleSafeDeleteGroup = (g: RecordItem["groups"][number]) => {
    if (item.groups.length <= 1) return;
    if (confirmDestructiveDelete && g.units.length > 0) {
      const ok = window.confirm(
        `「${g.name}」下包含 ${g.units.length} ${cat.itemUnit}记录，确定删除整${cat.groupUnit}吗？`
      );
      if (!ok) return;
    }
    onDeleteGroup(g.id);
  };

  const handleBatchAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const count = Math.min(200, Math.max(1, parseInt(batchAddCount || "0", 10) || 0));
    if (count > 0) {
      const start = activeGroup.units.length + 1;
      const names = Array.from(
        { length: count },
        (_, idx) => `第 ${start + idx} ${cat.itemUnit}`
      );
      onBatchAddUnits(activeGroup.id, names);
    }
    setBatchAddOpen(false);
    setBatchAddCount(String(defaultBatchAdd));
  };

  const handleBatchDelete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || activeGroup.units.length === 0) return;
    const count = Math.min(
      activeGroup.units.length,
      Math.max(1, parseInt(batchDelCount || "0", 10) || 0)
    );
    const targets = activeGroup.units.slice(-count);
    const doneCount = targets.filter((u) => u.isDone).length;
    if (confirmDestructiveDelete && doneCount > 0) {
      const ok = window.confirm(
        `待删除的末尾 ${count} ${cat.itemUnit}中包含 ${doneCount} ${cat.itemUnit}已读记录，确定删除吗？`
      );
      if (!ok) return;
    }
    onBatchDeleteUnits(targets.map((u) => u.id));
    setBatchDelOpen(false);
    setBatchDelCount(String(defaultBatchDelete));
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onToggleItemDone(item.id, progress < 1)}
              title="单击切换整部完成状态"
              className="cursor-pointer hover:opacity-75 text-zinc-900 dark:text-zinc-100"
            >
              <ProgressCircle progress={progress} size={18} />
            </button>
            {editingTitle ? (
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitTitle();
                  if (e.key === "Escape") setEditingTitle(false);
                }}
                className="px-2 py-0.5 text-sm font-semibold rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none w-72"
              />
            ) : (
              <h2
                onDoubleClick={() => {
                  setTitleDraft(item.title);
                  setEditingTitle(true);
                }}
                title="双击修改主标题"
                className="editable-text text-base font-semibold truncate cursor-text"
              >
                {item.title}
              </h2>
            )}
            <span className="text-xs text-zinc-500 tabular-nums shrink-0">
              {progressPct}%
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditItem(item);
              }}
              className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              编辑
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`确定删除「${item.title}」及其全部记录吗？`)) {
                  onDeleteItem(item.id);
                  onClose();
                }
              }}
              className="p-1.5 rounded-md text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              title="删除记录"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              title="关闭 (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Upper Area: Left Large Cover + Right Info & Note */}
          <div className="flex flex-col sm:flex-row gap-5">
            {/* Top-left Large Cover */}
            <div className="shrink-0 self-center sm:self-start">
              {item.coverDataUrl ? (
                <button
                  type="button"
                  onClick={() => onPreviewCover(item.coverDataUrl, item.title)}
                  title="点击放大查看原图"
                  className="p-0 border-0 bg-transparent cursor-zoom-in rounded-xl overflow-hidden block"
                >
                  <img
                    src={item.coverDataUrl}
                    alt={item.title}
                    className="w-36 h-52 sm:w-40 sm:h-56 object-cover rounded-xl border border-zinc-200 dark:border-zinc-700 shadow-sm hover:opacity-95 transition"
                  />
                </button>
              ) : (
                <div className="w-36 h-52 sm:w-40 sm:h-56 rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950/60 flex flex-col items-center justify-center gap-2 text-zinc-400 select-none">
                  <ImageOff className="w-7 h-7 opacity-60" />
                  <span className="text-xs">暂无封面</span>
                </div>
              )}
            </div>

            {/* Right: Metadata + Note/Synopsis */}
            <div className="flex-1 min-w-0 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                  {cat.label}
                </span>
                {item.subCategory && (
                  <span className="px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400">
                    {item.subCategory}
                  </span>
                )}
                {item.isHidden && (
                  <span className="px-2 py-0.5 rounded-md border border-dashed border-zinc-400 text-zinc-500 inline-flex items-center gap-1">
                    <EyeOff className="w-3 h-3" />
                    隐藏
                  </span>
                )}
                {cat.supportsSerialStatus && serialLabel && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSerialStatus(item.id, nextSerialStatus(item.serialStatus))
                    }
                    title="单击切换连载状态"
                    className={`px-2 py-0.5 rounded-md inline-flex items-center gap-1 cursor-pointer ${
                      item.serialStatus === "ongoing"
                        ? "border border-dashed border-zinc-400 text-zinc-700 dark:text-zinc-300"
                        : item.serialStatus === "completed"
                        ? "border border-solid border-zinc-700 dark:border-zinc-300 font-medium"
                        : "border border-dotted border-zinc-400 text-zinc-500"
                    }`}
                  >
                    {item.serialStatus === "dropped" && <Slash className="w-3 h-3" />}
                    {serialLabel}
                  </button>
                )}
                {item.duration && (
                  <span className="text-zinc-500 dark:text-zinc-400 ml-1">
                    {item.duration}
                  </span>
                )}
              </div>

              {visibleGenres.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {visibleGenres.map((g) => {
                    const isH = hiddenGenreNames.has(g);
                    return (
                      <span
                        key={g}
                        className={`text-xs px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                          isH
                            ? "border border-dashed border-zinc-400 dark:border-zinc-600 text-zinc-500"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                        }`}
                      >
                        {isH && <EyeOff className="w-2.5 h-2.5" />}
                        {g}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Note / Synopsis box */}
              <div className="flex-1 flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3 min-h-[120px]">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    备注 / 简介
                  </span>
                  {editingNote ? (
                    <button
                      type="button"
                      onClick={commitNote}
                      className="text-xs text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer font-medium"
                    >
                      <Check className="w-3.5 h-3.5" />
                      保存
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setNoteDraft(item.note || "");
                        setEditingNote(true);
                      }}
                      className="text-xs text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      编辑备注
                    </button>
                  )}
                </div>
                {editingNote ? (
                  <textarea
                    autoFocus
                    rows={4}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    onBlur={commitNote}
                    placeholder="输入简介、观后感、错题备注..."
                    className="w-full flex-1 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-md p-2 resize-none focus:outline-none"
                  />
                ) : (
                  <div
                    onClick={() => {
                      setNoteDraft(item.note || "");
                      setEditingNote(true);
                    }}
                    className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap flex-1 cursor-text"
                  >
                    {item.note ? (
                      item.note
                    ) : (
                      <span className="text-zinc-400">
                        暂无备注或简介，点击此处可直接填写…
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Lower Square Panel: Row 1 = Season/Volume Tabs, Below = Episodes/Chapters */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 overflow-hidden">
            {/* Row 1: Season / Volume / Paper Tabs */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5">
                {item.groups.map((g) => {
                  const active = activeGroup?.id === g.id;
                  const gp = getGroupProgress(g);
                  const gKey = `g:${g.id}`;
                  return (
                    <div
                      key={g.id}
                      onClick={() => setSelectedGroupId(g.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer transition border ${
                        active
                          ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-medium"
                          : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleGroupDone(g.id, gp < 1);
                        }}
                        title={`切换本${cat.groupUnit}状态`}
                        className="cursor-pointer hover:opacity-75"
                      >
                        <ProgressCircle progress={gp} size={13} />
                      </button>

                      {editingKey === gKey ? (
                        <input
                          autoFocus
                          value={editingText}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setEditingText(e.target.value)}
                          onBlur={() => commitSubEdit("group", g.id, g.name)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitSubEdit("group", g.id, g.name);
                            if (e.key === "Escape") setEditingKey(null);
                          }}
                          className="w-24 px-1 py-0 text-xs rounded bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100 border border-zinc-400 focus:outline-none"
                        />
                      ) : (
                        <span
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingKey(gKey);
                            setEditingText(g.name);
                          }}
                          title="双击修改名称"
                        >
                          {g.name}
                        </span>
                      )}

                      {item.groups.length > 1 && active && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSafeDeleteGroup(g);
                          }}
                          title={`删除此${cat.groupUnit}`}
                          className="opacity-70 hover:opacity-100 cursor-pointer ml-0.5"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    onAddGroup(item.id, `第 ${item.groups.length + 1} ${cat.groupUnit}`)
                  }
                  title={`新增一${cat.groupUnit}`}
                  className="px-2 py-1 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  {cat.groupUnit}
                </button>
              </div>

              {/* Right controls for selected season's episodes */}
              {activeGroup && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setUnitsLayout((v) => (v === "grid" ? "list" : "grid"))
                    }
                    title={unitsLayout === "grid" ? "切换为竖排清单" : "切换为方格矩阵"}
                    className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
                  >
                    {unitsLayout === "grid" ? (
                      <List className="w-3.5 h-3.5" />
                    ) : (
                      <LayoutGrid className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onAddUnit(
                        activeGroup.id,
                        `第 ${activeGroup.units.length + 1} ${cat.itemUnit}`
                      )
                    }
                    title={`加一${cat.itemUnit}`}
                    className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs cursor-pointer"
                  >
                    +{cat.itemUnit}
                  </button>

                  {batchAddOpen ? (
                    <form onSubmit={handleBatchAdd} className="inline-flex items-center gap-1">
                      <input
                        autoFocus
                        type="number"
                        min={1}
                        max={200}
                        value={batchAddCount}
                        onChange={(e) => setBatchAddCount(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setBatchAddOpen(false);
                        }}
                        className="w-12 h-6 px-1 text-xs rounded border border-zinc-900 dark:border-zinc-300 bg-zinc-50 dark:bg-zinc-950 text-center"
                      />
                      <button
                        type="submit"
                        className="px-1.5 h-6 rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[11px] cursor-pointer"
                      >
                        加
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setBatchDelOpen(false);
                        setBatchAddOpen(true);
                        setBatchAddCount(String(defaultBatchAdd));
                      }}
                      className="px-1.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs text-zinc-500 cursor-pointer"
                    >
                      +N
                    </button>
                  )}

                  {activeGroup.units.length > 0 &&
                    (batchDelOpen ? (
                      <form onSubmit={handleBatchDelete} className="inline-flex items-center gap-1">
                        <input
                          autoFocus
                          type="number"
                          min={1}
                          max={activeGroup.units.length}
                          value={batchDelCount}
                          onChange={(e) => setBatchDelCount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setBatchDelOpen(false);
                          }}
                          className="w-12 h-6 px-1 text-xs rounded border border-zinc-900 dark:border-zinc-300 bg-zinc-50 dark:bg-zinc-950 text-center"
                        />
                        <button
                          type="submit"
                          className="px-1.5 h-6 rounded bg-red-600 text-white text-[11px] cursor-pointer"
                        >
                          删
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setBatchAddOpen(false);
                          setBatchDelOpen(true);
                          setBatchDelCount(
                            String(Math.min(defaultBatchDelete, activeGroup.units.length))
                          );
                        }}
                        className="px-1.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs text-zinc-500 hover:text-red-500 cursor-pointer"
                      >
                        -N
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Units Content Area (Blank if 0 episodes) */}
            <div className="p-4 min-h-[160px]">
              {!activeGroup || activeGroup.units.length === 0 ? (
                <div className="h-32 flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                  <span>本{cat.groupUnit}暂无{cat.itemUnit}数</span>
                  {activeGroup && (
                    <button
                      type="button"
                      onClick={() =>
                        onAddUnit(activeGroup.id, `第 1 ${cat.itemUnit}`)
                      }
                      className="px-2.5 py-1 rounded-md border border-dashed border-zinc-300 dark:border-zinc-700 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                    >
                      + 添加第 1 {cat.itemUnit}
                    </button>
                  )}
                </div>
              ) : unitsLayout === "grid" ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {activeGroup.units.map((u) => {
                    const uKey = `u:${u.id}`;
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onToggleUnitDone(u.id, !u.isDone)}
                            className="cursor-pointer hover:opacity-75 text-zinc-900 dark:text-zinc-100"
                          >
                            <ProgressCircle progress={u.isDone ? 1 : 0} size={13} />
                          </button>
                          {editingKey === uKey ? (
                            <input
                              autoFocus
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onBlur={() => commitSubEdit("unit", u.id, u.name)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitSubEdit("unit", u.id, u.name);
                                if (e.key === "Escape") setEditingKey(null);
                              }}
                              className="w-full px-1 py-0 text-xs rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none"
                            />
                          ) : (
                            <span
                              onDoubleClick={() => {
                                setEditingKey(uKey);
                                setEditingText(u.name);
                              }}
                              title="双击修改名称"
                              className={`editable-text truncate cursor-text ${
                                u.isDone ? "text-zinc-400" : "text-zinc-900 dark:text-zinc-100"
                              }`}
                            >
                              {u.name}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteUnit(u.id)}
                          title={`删除此${cat.itemUnit}`}
                          className="text-zinc-400 hover:text-red-500 cursor-pointer shrink-0"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-1">
                  {activeGroup.units.map((u) => {
                    const uKey = `u:${u.id}`;
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-zinc-900 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onToggleUnitDone(u.id, !u.isDone)}
                            className="cursor-pointer hover:opacity-75 text-zinc-900 dark:text-zinc-100"
                          >
                            <ProgressCircle progress={u.isDone ? 1 : 0} size={14} />
                          </button>
                          {editingKey === uKey ? (
                            <input
                              autoFocus
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onBlur={() => commitSubEdit("unit", u.id, u.name)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitSubEdit("unit", u.id, u.name);
                                if (e.key === "Escape") setEditingKey(null);
                              }}
                              className="w-56 px-1.5 py-0.5 text-xs rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none"
                            />
                          ) : (
                            <span
                              onDoubleClick={() => {
                                setEditingKey(uKey);
                                setEditingText(u.name);
                              }}
                              title="双击修改名称"
                              className={`editable-text truncate cursor-text ${
                                u.isDone ? "text-zinc-400" : "text-zinc-900 dark:text-zinc-100"
                              }`}
                            >
                              {u.name}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteUnit(u.id)}
                          title={`删除此${cat.itemUnit}`}
                          className="w-5 h-5 rounded text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
