import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { getCategoryConfig, type CategoryId } from "../config/categories";
import type { RecordItem } from "../types/record";

interface GenreManagerModalProps {
  open: boolean;
  category: CategoryId;
  genres: string[];
  items: RecordItem[];
  onClose: () => void;
  onAdd: (category: CategoryId, name: string) => Promise<void>;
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
  onRename,
  onDelete,
}: GenreManagerModalProps) {
  const [newName, setNewName] = useState("");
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
      await onAdd(category, trimmed);
      setNewName("");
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
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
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
            修改或删除标签名后，当前分类下所有关联作品的标签会**自动同步更新**（重名时自动合并去重）。
          </p>

          <form onSubmit={(e) => void handleAdd(e)} className="flex items-center gap-2">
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
          </form>

          <div className="max-h-72 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg">
            {genres.length === 0 ? (
              <div className="py-6 text-center text-zinc-400">暂无题材标签</div>
            ) : (
              genres.map((g) => {
                const used = countUsage(g);
                const isEditing = editing === g;
                return (
                  <div
                    key={g}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-zinc-900"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => void commitRename(g)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void commitRename(g);
                            if (e.key === "Escape") setEditing(null);
                          }}
                          className="flex-1 px-2 py-0.5 rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none"
                        />
                      ) : (
                        <span
                          onDoubleClick={() => {
                            setEditing(g);
                            setEditValue(g);
                          }}
                          title="双击修改标签名"
                          className="editable-text font-medium truncate cursor-text"
                        >
                          {g}
                        </span>
                      )}
                      <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                        {used} 条
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isEditing ? (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => void commitRename(g)}
                          className="p-1 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          title="保存"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(g);
                            setEditValue(g);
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
                        onClick={() => void handleDelete(g)}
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
