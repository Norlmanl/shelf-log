import { useEffect, useState } from "react";
import { RefreshCw, ArrowDownToLine } from "lucide-react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

interface UpdateButtonProps {
  autoCheckOnStart?: boolean;
  onNotify: (msg: string) => void;
}

function isTauriEnv(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function UpdateButton({ autoCheckOnStart = false, onNotify }: UpdateButtonProps) {
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<Update | null>(null);

  useEffect(() => {
    if (!autoCheckOnStart || !isTauriEnv()) return;
    let cancelled = false;
    void check()
      .then((u) => {
        if (!cancelled && u) {
          setPendingUpdate(u);
          onNotify(`发现新版本 v${u.version}，点击右上角即可一键更新`);
        }
      })
      .catch(() => {
        // silent on startup
      });
    return () => {
      cancelled = true;
    };
  }, [autoCheckOnStart]);

  const handleCheck = async () => {
    if (!isTauriEnv()) {
      onNotify("请在桌面端 .exe 中使用一键更新");
      return;
    }
    setChecking(true);
    try {
      const update = await check();
      if (update) {
        setPendingUpdate(update);
        onNotify(`发现新版本 v${update.version}，点击按钮即可直接更新`);
      } else {
        setPendingUpdate(null);
        onNotify("当前已是最新版本");
      }
    } catch (err) {
      const msg = String(err);
      if (msg.includes("YOUR_GITHUB_USERNAME") || msg.includes("404")) {
        onNotify("尚未配置 GitHub Releases 更新地址");
      } else {
        onNotify(`检查更新失败：${msg}`);
      }
    } finally {
      setChecking(false);
    }
  };

  const handleInstall = async () => {
    if (!pendingUpdate) return;
    setInstalling(true);
    setProgressPct(0);
    let downloaded = 0;
    let contentLength = 0;
    try {
      await pendingUpdate.downloadAndInstall((event) => {
        if (event.event === "Started") {
          contentLength = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (contentLength > 0) {
            setProgressPct(Math.min(100, Math.round((downloaded / contentLength) * 100)));
          }
        } else if (event.event === "Finished") {
          setProgressPct(100);
        }
      });
      onNotify("更新安装完成，正在重启...");
      await relaunch();
    } catch (err) {
      onNotify(`更新失败：${String(err)}`);
      setInstalling(false);
      setProgressPct(null);
    }
  };

  if (pendingUpdate) {
    return (
      <button
        type="button"
        disabled={installing}
        onClick={() => void handleInstall()}
        title={`点击立即下载并更新到 v${pendingUpdate.version}`}
        className="px-2.5 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
      >
        <ArrowDownToLine className="w-3.5 h-3.5" />
        {installing
          ? progressPct !== null
            ? `更新中 ${progressPct}%`
            : "更新中..."
          : `一键更新 v${pendingUpdate.version}`}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={checking}
      onClick={() => void handleCheck()}
      title="检查 GitHub Releases 新版本"
      className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
      {checking ? "检查中..." : "检查更新"}
    </button>
  );
}
