import { useState } from "react";
import { Check, Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { getCategoryConfig, type CategoryId } from "../config/categories";
import type { GenreItem, RecordItem } from "../types/record";

interface GenreManagerModalProps {
  open: boolean;
  category: CategoryId;
  genres: GenreItem[];
  items: RecordItem[];
  onClose: () => void;
  onAdd: (category: CategoryId, name: string, isHidden: boolean) => Promise<void>;
  onToggleHidden: (category: CategoryId, name: string, isHidden: boolean) => Promise<void>;
  onRename: (category: CategoryId, oldName: string, newName: string) => Promise<void>;
  onDelete: (category: CategoryId, name: string) => Promise<void>;
}

export function GenreManagerModal({
  open,
  category,
  genres,
  items,
  onClose,
  onAdd,
  onToggleHidden,
  onRename,
  onDelete,
}: GenreManagerModalProps) {
  const [newName, setNewName] = useState("");
  const [newIsHidden, setNewIsHidden] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const cat = getCategoryConfig(category);
  const catItems = items.filter((i) => i.category === category);

  const countUsage = (genre: string) =>
    catItems.filter((i) => i.genres.includes(genre)).length;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await onAdd(category, trimmed, newIsHidden);
      setNewName("");
      setNewIsHidden(false);
    } finally {
      setBusy(false);
    }
  };

  const commitRename = async (oldName: string) => {
    const trimmed = editValue.trim();
    setEditing(null);
    if (!trimmed || trimmed === oldName) return;
    setBusy(true);
    try {
      await onRename(category, oldName, trimmed);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (genre: string) => {
    const used = countUsage(genre);
    if (used > 0) {
      const ok = window.confirm(
        `当前有 ${used} 条${cat.label}记录使用了「${genre}」标签。\n删除后将同步从这些作品中移除该标签，确定删除吗？`
      );
      if (!ok) return;
    }
    setBusy(true);
    try {
      await onDelete(category, genre);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">
            管理「{cat.label}」题材标签
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <p className="text-zinc-500 dark:text-zinc-400">
            修改或删除标签会自动同步所有作品；设为<strong>隐藏标签</strong>后，正常界面不显示，仅在按下隐藏快捷键后可见。
          </p>

          <form onSubmit={(e) => void handleAdd(e)} className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={cat.placeholders.customGenre}
                className="flex-1 px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
              />
              <button
                type="submit"
                disabled={busy || !newName.trim()}
                className="px-3 py-1.5 rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                新增
              </button>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newIsHidden}
                onChange={(e) => setNewIsHidden(e.target.checked)}
                className="accent-zinc-900 dark:accent-zinc-100"
              />
              <EyeOff className="w-3 h-3" />
              新增为隐藏标签
            </label>
          </form>

          <div className="max-h-72 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg">
            {genres.length === 0 ? (
              <div className="py-6 text-center text-zinc-400">暂无题材标签</div>
            ) : (
              genres.map((g) => {
                const used = countUsage(g.name);
                const isEditing = editing === g.name;
                return (
                  <div
                    key={g.name}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-zinc-900"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => void commitRename(g.name)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void commitRename(g.name);
                            if (e.key === "Escape") setEditing(null);
                          }}
                          className="flex-1 px-2 py-0.5 rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none"
                        />
                      ) : (
                        <span
                          onDoubleClick={() => {
                            setEditing(g.name);
                            setEditValue(g.name);
                          }}
                          title="双击修改标签名"
                          className={`editable-text font-medium truncate cursor-text ${
                            g.isHidden ? "text-zinc-500" : ""
                          }`}
                        >
                          {g.name}
                        </span>
                      )}
                      {g.isHidden && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded border border-dashed border-zinc-400 text-zinc-500 shrink-0">
                          隐藏
                        </span>
                      )}
                      <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                        {used} 条
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onToggleHidden(category, g.name, !g.isHidden)}
                        title={g.isHidden ? "取消隐藏标签" : "设为隐藏标签"}
                        className={`p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer ${
                          g.isHidden
                            ? "text-zinc-900 dark:text-zinc-100"
                            : "text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                        }`}
                      >
                        {g.isHidden ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {isEditing ? (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => void commitRename(g.name)}
                          className="p-1 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          title="保存"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(g.name);
                            setEditValue(g.name);
                          }}
                          className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          title="重命名（同步所有作品）"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(g.name)}
                        className="p-1 rounded text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title="删除标签（同步从所有作品移除）"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
