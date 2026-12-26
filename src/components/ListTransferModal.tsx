import { useEffect, useRef, useState } from "react";
import { Download, EyeOff, FileSpreadsheet, FileText, FileJson, Upload, X } from "lucide-react";

export type ImportMode = "merge" | "overwrite";

interface ListTransferModalProps {
  open: boolean;
  totalCount: number;
  visibleCount: number;
  defaultIncludeHidden: boolean;
  onClose: () => void;
  onExportCsv: (includeHidden: boolean) => void;
  onExportMarkdown: (includeHidden: boolean) => void;
  onExportJson: (includeHidden: boolean) => Promise<void>;
  onImportFile: (file: File, mode: ImportMode) => Promise<void>;
}

export function ListTransferModal({
  open,
  totalCount,
  visibleCount,
  defaultIncludeHidden,
  onClose,
  onExportCsv,
  onExportMarkdown,
  onExportJson,
  onImportFile,
}: ListTransferModalProps) {
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [includeHidden, setIncludeHidden] = useState(defaultIncludeHidden);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setIncludeHidden(defaultIncludeHidden);
  }, [open, defaultIncludeHidden]);

  if (!open) return null;

  const exportCount = includeHidden ? totalCount : visibleCount;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (importMode === "overwrite") {
      const ok = window.confirm(
        `确定使用「${file.name}」覆盖回溯吗？\n当前全部 ${totalCount} 条记录将被替换为该清单/备份文件中的内容。`
      );
      if (!ok) return;
    }

    setBusy(true);
    try {
      await onImportFile(file, importMode);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">清单导出与回溯导入</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {/* Export Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                导出文件（将导出 {exportCount} 条记录）
              </div>
              {totalCount > visibleCount && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeHidden}
                    onChange={(e) => setIncludeHidden(e.target.checked)}
                    className="accent-zinc-900 dark:accent-zinc-100"
                  />
                  <EyeOff className="w-3 h-3" />
                  包含隐藏记录
                </label>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onExportCsv(includeHidden)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between cursor-pointer text-left"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  导出 CSV 清单（.csv）
                </span>
                <span className="text-[11px] text-zinc-500">Excel 可读 · 支持回溯导入</span>
              </button>

              <button
                type="button"
                onClick={() => onExportMarkdown(includeHidden)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between cursor-pointer text-left"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FileText className="w-4 h-4 shrink-0" />
                  导出 Markdown 清单（.md）
                </span>
                <span className="text-[11px] text-zinc-500">纯文本阅读与存档</span>
              </button>

              <button
                type="button"
                onClick={() => void onExportJson(includeHidden)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between cursor-pointer text-left"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FileJson className="w-4 h-4 shrink-0" />
                  导出完整 JSON 备份（.json）
                </span>
                <span className="text-[11px] text-zinc-500">含封面图片 · 无损迁移</span>
              </button>
            </div>
          </div>

          {/* Import / Rollback Section */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
            <div className="font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              导入清单 / 回溯恢复（支持 .csv 与 .json）
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportMode("merge")}
                className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                  importMode === "merge"
                    ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <div className="font-medium">合并导入</div>
                <div className="text-[11px] opacity-75 mt-0.5">保留现有记录并追加</div>
              </button>

              <button
                type="button"
                onClick={() => setImportMode("overwrite")}
                className={`px-2.5 py-2 rounded-lg border text-left transition cursor-pointer ${
                  importMode === "overwrite"
                    ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100"
                    : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                <div className="font-medium">覆盖回溯</div>
                <div className="text-[11px] opacity-75 mt-0.5">还原至该文件历史状态</div>
              </button>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium hover:opacity-90 transition cursor-pointer disabled:opacity-50"
            >
              {busy ? "导入中..." : "选择 .csv 清单或 .json 备份文件"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
