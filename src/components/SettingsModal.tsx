import { useRef, useState } from "react";
import {
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Shield,
  Sliders,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  BUILTIN_METADATA_SOURCES,
  BUILTIN_SEARCH_ENGINES,
  DEFAULT_VIEW_BY_CATEGORY,
  formatShortcut,
  type AppSettings,
  type CustomSearchEngine,
  type DetailUnitsLayout,
  type ExportHiddenPolicy,
} from "../hooks/useSettings";
import type { ThemeMode } from "../hooks/useTheme";

interface SettingsModalProps {
  open: boolean;
  appVersion: string;
  themeMode: ThemeMode;
  dataDir: string;
  settings: AppSettings;
  onClose: () => void;
  onSetThemeMode: (mode: ThemeMode) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetAllSettings: () => void;
  onChangeDataDir: () => Promise<void>;
  onOpenDataDir: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type SettingsTab = "display" | "search" | "privacy" | "storage";

export function SettingsModal({
  open,
  appVersion,
  themeMode,
  dataDir,
  settings,
  onClose,
  onSetThemeMode,
  onUpdateSettings,
  onResetAllSettings,
  onChangeDataDir,
  onOpenDataDir,
  onNotify,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("display");
  const [newEngineName, setNewEngineName] = useState("");
  const [newEngineUrl, setNewEngineUrl] = useState("");
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const engineFileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const allEngines = [
    ...BUILTIN_SEARCH_ENGINES.map((e) => ({ id: e.id, name: e.name })),
    ...settings.customSearchEngines.map((e) => ({
      id: e.id,
      name: `${e.name}（自定义）`,
    })),
  ];

  const handleAddCustomEngine = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newEngineName.trim();
    const urlTemplate = newEngineUrl.trim();
    if (!name || !urlTemplate) return;
    if (!urlTemplate.startsWith("http://") && !urlTemplate.startsWith("https://")) {
      onNotify("搜索引擎链接必须以 http:// 或 https:// 开头");
      return;
    }
    const created: CustomSearchEngine = {
      id: `custom_${Date.now()}`,
      name,
      urlTemplate,
    };
    onUpdateSettings({
      customSearchEngines: [...settings.customSearchEngines, created],
      defaultSearchEngine: created.id,
    });
    setNewEngineName("");
    setNewEngineUrl("");
    onNotify(`已添加自定义搜图引擎「${name}」`);
  };

  const handleDeleteCustomEngine = (id: string) => {
    const remaining = settings.customSearchEngines.filter((e) => e.id !== id);
    onUpdateSettings({
      customSearchEngines: remaining,
      defaultSearchEngine:
        settings.defaultSearchEngine === id
          ? "bing_cn"
          : settings.defaultSearchEngine,
    });
  };

  const handleExportEngines = () => {
    const json = JSON.stringify(settings.customSearchEngines, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shelflog-search-engines.json";
    a.click();
    URL.revokeObjectURL(url);
    onNotify("已导出自定义搜索引擎 JSON");
  };

  const handleImportEngines = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as CustomSearchEngine[];
      if (!Array.isArray(parsed)) throw new Error("JSON 根节点必须是数组");
      const valid = parsed.filter(
        (x) =>
          x &&
          typeof x.name === "string" &&
          typeof x.urlTemplate === "string" &&
          x.name.trim() &&
          x.urlTemplate.startsWith("http")
      );
      if (valid.length === 0) throw new Error("未找到有效的搜索引擎配置");
      const merged = [...settings.customSearchEngines];
      for (const item of valid) {
        const id = item.id || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        if (!merged.some((m) => m.urlTemplate === item.urlTemplate)) {
          merged.push({ id, name: item.name.trim(), urlTemplate: item.urlTemplate.trim() });
        }
      }
      onUpdateSettings({ customSearchEngines: merged });
      onNotify(`已导入 ${valid.length} 个自定义搜索引擎`);
    } catch (err) {
      onNotify(`导入搜索引擎失败：${String(err)}`);
    }
  };

  const handleRecordShortcut = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!recordingShortcut) return;
    e.preventDefault();
    e.stopPropagation();
    const key = e.key.toLowerCase();
    if (["control", "shift", "alt", "meta"].includes(key)) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      onNotify("快捷键必须包含 Ctrl 或 Alt 修饰键");
      return;
    }
    onUpdateSettings({
      hiddenShortcut: {
        ctrl: e.ctrlKey || e.metaKey,
        shift: e.shiftKey,
        alt: e.altKey,
        key,
      },
    });
    setRecordingShortcut(false);
    onNotify("已更新隐藏切换快捷键");
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content with Sidebar Tabs */}
        <div className="flex flex-col sm:flex-row flex-1 min-h-0 overflow-hidden">
          <nav className="sm:w-40 shrink-0 border-b sm:border-b-0 sm:border-r border-zinc-200 dark:border-zinc-800 p-2 flex sm:flex-col gap-1 overflow-x-auto bg-zinc-50/70 dark:bg-zinc-950/40">
            {(
              [
                { id: "display", label: "外观与显示", icon: Sliders },
                { id: "search", label: "封面与资料库", icon: Globe },
                { id: "privacy", label: "交互与隐私", icon: Shield },
                { id: "storage", label: "存储与更新", icon: FolderOpen },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-2 rounded-lg text-xs inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium"
                      : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
            {/* Tab 1: Display */}
            {tab === "display" && (
              <>
                <div className="space-y-2">
                  <div className="font-medium text-zinc-800 dark:text-zinc-200">
                    明暗主题
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "system", label: "跟随系统", icon: Monitor },
                        { id: "light", label: "浅色模式", icon: Sun },
                        { id: "dark", label: "深色模式", icon: Moon },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = themeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSetThemeMode(opt.id)}
                          className={`py-2 px-3 rounded-lg border inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                            active
                              ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-medium"
                              : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="font-medium text-zinc-800 dark:text-zinc-200">
                    卡片显示元素
                  </div>
                  {(
                    [
                      { key: "showProgressPct", label: "在条目上显示进度百分比（如 25%）" },
                      { key: "showSerialBadge", label: "在条目上显示连载状态标签（连载中 / 已完结 / 太监）" },
                      { key: "showCardNote", label: "在小图列表卡片上显示备注摘要" },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-3 py-1 cursor-pointer select-none"
                    >
                      <span className="text-zinc-700 dark:text-zinc-300">
                        {item.label}
                      </span>
                      <input
                        type="checkbox"
                        checked={settings[item.key]}
                        onChange={(e) =>
                          onUpdateSettings({ [item.key]: e.target.checked })
                        }
                        className="accent-zinc-900 dark:accent-zinc-100"
                      />
                    </label>
                  ))}
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="font-medium text-zinc-800 dark:text-zinc-200">
                    作品详情弹窗 · 集数默认排版
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: "grid", label: "方格矩阵（一屏看多集）" },
                        { id: "list", label: "竖排清单（长集名更清晰）" },
                      ] as { id: DetailUnitsLayout; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ detailUnitsLayout: opt.id })
                        }
                        className={`py-2 px-3 rounded-lg border cursor-pointer transition ${
                          settings.detailUnitsLayout === opt.id
                            ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 font-medium"
                            : "bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-zinc-500">
                    重置各分类的视图模式与并排列数
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        viewByCategory: DEFAULT_VIEW_BY_CATEGORY,
                      });
                      onNotify("已重置所有分类的视图与列数");
                    }}
                    className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    恢复默认视图
                  </button>
                </div>
              </>
            )}

            {/* Tab 2: Cover Search Engines */}
            {tab === "search" && (
              <>
                <div className="space-y-2">
                  <label className="block font-medium text-zinc-800 dark:text-zinc-200">
                    默认联网搜图引擎
                  </label>
                  <select
                    value={settings.defaultSearchEngine}
                    onChange={(e) =>
                      onUpdateSettings({ defaultSearchEngine: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  >
                    {allEngines.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                  <div className="space-y-1 pt-1 text-[11px] text-zinc-500">
                    {BUILTIN_SEARCH_ENGINES.map((e) => (
                      <div key={e.id}>
                        • <strong className="text-zinc-700 dark:text-zinc-300">{e.name}</strong>：{e.desc}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <label className="block font-medium text-zinc-800 dark:text-zinc-200">
                    默认搜图关键词模板（用 <code className="px-1 rounded bg-zinc-100 dark:bg-zinc-800">{"{title}"}</code> 代表作品名）
                  </label>
                  <input
                    type="text"
                    value={settings.searchQueryTemplate}
                    onChange={(e) =>
                      onUpdateSettings({ searchQueryTemplate: e.target.value })
                    }
                    placeholder="{title} 封面 海报"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="font-medium text-zinc-800 dark:text-zinc-200">
                    按名称导入资料 · 默认资料库与 TMDB（选填）
                  </div>
                  <select
                    value={settings.defaultMetadataSource}
                    onChange={(e) =>
                      onUpdateSettings({ defaultMetadataSource: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  >
                    {BUILTIN_METADATA_SOURCES.map((src) => (
                      <option key={src.id} value={src.id}>
                        {src.name} — {src.desc}
                      </option>
                    ))}
                  </select>
                  <input
                    type="password"
                    value={settings.tmdbApiKey}
                    onChange={(e) =>
                      onUpdateSettings({ tmdbApiKey: e.target.value })
                    }
                    placeholder="TMDB API Key（选填，填写后可解锁 TMDB 中文影视资料导入）"
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                  <input
                    type="password"
                    value={settings.bangumiToken}
                    onChange={(e) =>
                      onUpdateSettings({ bangumiToken: e.target.value })
                    }
                    placeholder="Bangumi Access Token（选填，开启下方 NSFW 开关后可检索分级条目）"
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  />
                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                      <span className="text-zinc-700 dark:text-zinc-300">
                        允许 NSFW 资料搜索（仅在按快捷键开启隐藏模式后生效，导入时自动勾选隐藏）
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.allowNsfwMetadata}
                        onChange={(e) =>
                          onUpdateSettings({ allowNsfwMetadata: e.target.checked })
                        }
                        className="accent-zinc-900 dark:accent-zinc-100"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                      <span className="text-zinc-500">
                        NSFW 模式下候选缩略图默认模糊预览（鼠标悬停时清晰显示）
                      </span>
                      <input
                        type="checkbox"
                        checked={settings.blurNsfwPreview}
                        onChange={(e) =>
                          onUpdateSettings({ blurNsfwPreview: e.target.checked })
                        }
                        className="accent-zinc-900 dark:accent-zinc-100"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="font-medium text-zinc-800 dark:text-zinc-200">
                    Google 官方搜图配置（Custom Search JSON API，选填）
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Google 免费提供每天 100 次查询，填写后可在软件内直接返回 Google 前 15 张图；不填也可在搜图面板一键跳浏览器搜图并 Ctrl+V 粘贴。
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      value={settings.googleApiKey}
                      onChange={(e) =>
                        onUpdateSettings({ googleApiKey: e.target.value })
                      }
                      placeholder="Google API Key"
                      className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                    />
                    <input
                      type="text"
                      value={settings.googleCx}
                      onChange={(e) =>
                        onUpdateSettings({ googleCx: e.target.value })
                      }
                      placeholder="搜索引擎 ID (CX)"
                      className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      自定义 / 导入搜索引擎
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => engineFileRef.current?.click()}
                        className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        导入 JSON
                      </button>
                      <button
                        type="button"
                        onClick={handleExportEngines}
                        disabled={settings.customSearchEngines.length === 0}
                        className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Download className="w-3 h-3" />
                        导出 JSON
                      </button>
                      <input
                        ref={engineFileRef}
                        type="file"
                        accept="application/json"
                        onChange={(e) => void handleImportEngines(e)}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <form onSubmit={handleAddCustomEngine} className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={newEngineName}
                        onChange={(e) => setNewEngineName(e.target.value)}
                        placeholder="引擎名称"
                        className="px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                      />
                      <input
                        type="url"
                        value={newEngineUrl}
                        onChange={(e) => setNewEngineUrl(e.target.value)}
                        placeholder="https://.../search?q={query}"
                        className="sm:col-span-2 px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!newEngineName.trim() || !newEngineUrl.trim()}
                      className="px-3 py-1.5 rounded-md bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      添加自定义引擎
                    </button>
                  </form>

                  {settings.customSearchEngines.length > 0 && (
                    <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                      {settings.customSearchEngines.map((eng) => (
                        <div
                          key={eng.id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">{eng.name}</div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {eng.urlTemplate}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomEngine(eng.id)}
                            className="p-1 text-zinc-400 hover:text-red-500 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Tab 3: Behavior & Privacy */}
            {tab === "privacy" && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-zinc-800 dark:text-zinc-200">
                      显示 / 隐藏隐私内容快捷键
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      点击右侧按钮后按下新的组合键（需含 Ctrl 或 Alt）
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRecordingShortcut(true)}
                    onBlur={() => setRecordingShortcut(false)}
                    onKeyDown={handleRecordShortcut}
                    className={`px-3 py-1.5 rounded-lg border font-mono text-xs cursor-pointer ${
                      recordingShortcut
                        ? "border-zinc-900 dark:border-zinc-100 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950"
                    }`}
                  >
                    {recordingShortcut
                      ? "请按下组合键..."
                      : formatShortcut(settings.hiddenShortcut)}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <label className="block font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                      批量加集（+N）默认数量
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={settings.defaultBatchAdd}
                      onChange={(e) =>
                        onUpdateSettings({
                          defaultBatchAdd: Math.max(1, parseInt(e.target.value, 10) || 10),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                      批量删集（-N）默认数量
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={settings.defaultBatchDelete}
                      onChange={(e) =>
                        onUpdateSettings({
                          defaultBatchDelete: Math.max(1, parseInt(e.target.value, 10) || 5),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-md bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 cursor-pointer select-none">
                  <div>
                    <div className="font-medium text-zinc-800 dark:text-zinc-200">
                      删除防误触二次确认
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      删除非空季或含已读记录的批量集数前弹出确认框
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.confirmDestructiveDelete}
                    onChange={(e) =>
                      onUpdateSettings({
                        confirmDestructiveDelete: e.target.checked,
                      })
                    }
                    className="accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>

                <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="font-medium text-zinc-800 dark:text-zinc-200">
                    导出清单 / 备份默认隐藏策略
                  </div>
                  <select
                    value={settings.exportHiddenPolicy}
                    onChange={(e) =>
                      onUpdateSettings({
                        exportHiddenPolicy: e.target.value as ExportHiddenPolicy,
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                  >
                    <option value="follow">跟随当前隐藏开关状态（推荐）</option>
                    <option value="never">默认不包含隐藏记录（最隐私）</option>
                    <option value="always">默认包含全部隐藏记录（适合全量备份）</option>
                  </select>
                </div>
              </>
            )}

            {/* Tab 4: Storage & Updates */}
            {tab === "storage" && (
              <>
                <div className="space-y-2">
                  <div className="font-medium text-zinc-800 dark:text-zinc-200">
                    本地数据存储目录
                  </div>
                  <div className="px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] break-all text-zinc-600 dark:text-zinc-400">
                    {dataDir || "加载中..."}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onChangeDataDir()}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      更换存储位置（自动迁移）
                    </button>
                    <button
                      type="button"
                      onClick={() => void onOpenDataDir()}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      在资源管理器中打开
                    </button>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800 cursor-pointer select-none">
                  <div>
                    <div className="font-medium text-zinc-800 dark:text-zinc-200">
                      启动时自动静默检查更新
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      打开软件时自动查询 GitHub Releases，有新版时高亮右上角更新按钮
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoCheckUpdateOnStart}
                    onChange={(e) =>
                      onUpdateSettings({
                        autoCheckUpdateOnStart: e.target.checked,
                      })
                    }
                    className="accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>

                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-zinc-500">
                    当前版本：<strong className="text-zinc-800 dark:text-zinc-200">v{appVersion}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm("确定恢复所有设置为默认值吗？（不会删除任何记录数据）")) {
                        onResetAllSettings();
                        onSetThemeMode("system");
                        onNotify("已恢复默认设置");
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 text-zinc-500 hover:text-red-500 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    恢复默认设置
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
