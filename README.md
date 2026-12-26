# ShelfLog · 个人记录本

> **⚠️ 声明（Disclaimer）**
> - **本软件由 AI 制作完成**，采用 MIT 协议开源。
> - **本软件只是一个纯本地的个人记录软件**，所有条目、进度、备注与封面均由用户自行管理并存储在本地。
> - **本软件不加入、也不计划加入任何导入外部源、抓取或追踪爬虫网站 / 第三方资源站的开放能力**，不提供任何影视、漫画、小说或题库资源的在线播放、追更抓取或下载功能。（联网能力仅限用户主动点击「联网搜封面」或「检查更新」时触发，导入的封面仍完整保存在本地。）

一款**本地优先、极简克制**的个人进度记录桌面软件，基于 **Tauri v2 + Rust + SQLite + React + TypeScript** 构建。

支持在同一套界面中统一记录 **影视剧、漫画、小说、习题 / Past Paper**。

👉 **直接下载 Windows 安装包**：前往 [Releases 页面](https://github.com/Norlmanl/shelf-log/releases/latest) 下载最新版 `ShelfLog_x.x.x_x64-setup.exe`（安装包仅 ~4 MB）。

---

## ✨ 核心特性（当前版本 `v1.1.1`）

- **四大记录类型，一套配置驱动**：
  - **影视剧**（形式子分类：`全部` / `电视剧` / `电影` / `短剧` / `动画`）→ 季 / 集
  - **漫画** → 卷 / 话
  - **小说** → 卷 / 章
  - **习题 / Past Paper** → 套卷 / 题
- **3 种视图模式 + 自定义并排列数（按分类独立记忆）**：
  - **小图列表**（默认）：封面缩略图 + 完整内联展开与快捷操作。
  - **海报大图**：统一 `2:3` 竖版海报网格，纯图形 `○ ◐ ●` 与百分比角标，下方配标题。
  - **纯标题视图**：极简无图紧凑单行模式，一屏快速浏览全库。
  - 支持快捷切换 `1 列`、`2 列` 或自由选择 **`1～6 列`** 并排显示。
- **作品详情弹窗（单击标题或封面弹出）**：
  - 左上角大块竖版封面（支持再点放大看原图），右侧展示基础信息与可**直接点击编辑保存**的「备注 / 简介」。
  - 下方整块方正区域：第一排为季名/卷名/套卷名标签栏，下方支持 **方格矩阵 / 竖排清单** 切换展示该季全部集数/章节/题号（无集数则留白），支持直接打卡、双击改名与批量增删。
- **隐藏记录 & 隐藏标签（快捷键一键显隐，默认 `Ctrl + Shift + H`）**：
  - 任意记录可勾选「设为隐藏记录」，任意题材标签可在「管理题材」中设为「隐藏标签」。
  - 未按快捷键时隐藏记录与隐藏标签均完全不可见；新建/编辑弹窗内提供 **「显示隐藏标签」** 按钮方便随时勾选或新增隐藏标签。
  - 按下快捷键后，隐藏记录与隐藏标签会直接出现在各自原本的分类中参与筛选、搜索和排序，顶部支持一键切 **「仅看隐藏」**。
- **跨形式题材筛选与标签管理（「管理题材」）**：
  - 支持按题材跨电视剧、电影、动画联合筛选；重命名或删除任意题材（含预设与自建）时**自动同步所有关联作品**。
- **纯图形进度状态 & 连载状态 & 多维排序**：
  - `○` 未读 · `◐` 部分已读（SVG 按比例填充）· `●` 已读，完全不靠颜色区分。
  - 影视剧、漫画、小说支持标注与筛选 `连载中 / 已完结 / 太监`（卡片标签单击即可循环切换）。
  - 支持按 **时间 / 首字母（中英拼音+数字自然排序）/ 进度百分比** 升序或降序排列，自动记住偏好。
- **多引擎联网搜封面（前 15 张 + Google 双方案 + 自定义 JSON 导入）**：
  - 内置 6 个搜图引擎：**Bing 图片（国内/国际）**、**Google 官方搜图（Custom Search JSON API，免费 100 次/天）**、**Bangumi 番组计划**、**iTunes 封面库**、**Wikimedia Commons**，统一返回前 **15 张**候选封面。
  - 搜图面板同时提供 **「Google 搜图」** 一键跳浏览器按钮（零 API Key，右键复制图片后回到弹窗按 `Ctrl + V` 即可保存为本地封面），并支持自定义关键词模板、手动新增或 JSON 导入/导出自定义引擎。
- **独立设置界面弹窗（`⚙️ 设置`）**：
  - 集中管理：明暗主题（`跟随系统 / 浅色 / 深色`）、卡片显示元素开关、详情默认排版、默认搜图引擎与自定义引擎、**自定义隐藏快捷键**、默认批量 `+N / -N` 数量、删前二次确认开关、导出隐藏策略、更换/一键打开本地数据目录、以及启动静默检查更新。
- **纯本地数据、清单回溯与一键自动更新**：
  - 支持导出 **CSV 清单（Excel 可读，UTF-8 BOM）**、**Markdown 清单** 与 **完整 JSON 备份（含封面）**，导入支持「合并导入」或「覆盖回溯」。
  - 基于 Tauri 官方 `tauri-plugin-updater` + GitHub Releases，点击右上角 **「检查更新」** 即可自动下载并重启升级。

---

## ⌨️ 常用快捷键与交互

| 操作 | 效果 |
| :--- | :--- |
| `Ctrl + Shift + H`（可在设置修改） | 全局切换显示 / 隐藏所有「隐藏记录」与「隐藏标签」 |
| **单击** 封面或主标题 | 弹出作品详情窗口（看大封面、编辑备注、按季刷集） |
| 弹窗内 `Ctrl + V` | 直接将剪贴板中的图片粘贴为封面 |
| **双击** 详情页标题 / 季名 / 集名 | 就地修改名称（`Enter` 保存，`Esc` 取消） |
| **单击** `○ / ◐ / ●` 图标 | 切换单集 / 整季 / 整部作品的已读状态 |
| **单击** 连载状态标签 | 循环切换 `连载中 → 已完结 → 太监` |

---

## 🛠 技术栈与目录结构

```text
shelf-log/
├── src/
│   ├── config/categories.ts       # 4大分类、单位名、连载状态与表单提示词配置
│   ├── hooks/
│   │   ├── useTheme.ts            # 跟随系统明暗主题 Hook
│   │   └── useSettings.ts         # 全局偏好、分类视图/列数、搜图引擎与快捷键配置
│   ├── types/record.ts            # 数据结构与进度计算逻辑
│   ├── services/api.ts            # Tauri invoke 封装（含浏览器 localStorage 降级）
│   ├── utils/listTransfer.ts      # CSV / Markdown 清单导出与 CSV 解析导入
│   ├── components/
│   │   ├── ProgressCircle.tsx     # ○ / ◐ / ● 纯图形进度组件
│   │   ├── CoverFrame.tsx         # 封面图与无图占位框架
│   │   ├── DetailModal.tsx        # 作品详情弹窗（大图+备注+季标签栏+集数矩阵/清单）
│   │   ├── SettingsModal.tsx      # 4 栏设置弹窗（显示/搜图引擎/隐私快捷键/存储更新）
│   │   ├── ItemModal.tsx          # 新建/编辑弹窗（隐藏标签展开、多引擎搜图、URL/Ctrl+V）
│   │   ├── GenreManagerModal.tsx  # 题材管理弹窗（改名/隐藏/删除并全作品同步）
│   │   ├── ListTransferModal.tsx  # 清单导出与合并/覆盖回溯导入弹窗
│   │   ├── RecordCard.tsx         # 小图列表 / 海报大图 / 纯标题三视图卡片
│   │   └── UpdateButton.tsx       # 一键检查更新与启动静默检查按钮
│   └── App.tsx
└── src-tauri/
    └── src/
        ├── models.rs              # Rust 数据结构定义
        ├── db.rs                  # SQLite 自动迁移、CRUD、隐藏标签、题材同步与备份
        ├── cover_search.rs        # 多引擎联网搜图（Bing/Bangumi/iTunes/Wikimedia/自定义）
        └── lib.rs                 # Tauri Commands 暴露层与数据目录管理
```

---

## 🚀 本地开发、打包与自动发版

### 前置环境
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- [Node.js](https://nodejs.org/) (LTS 18+)
- Windows 需安装 Visual Studio C++ Build Tools（Win10/11 已自带 WebView2）

### 本地运行与打包
```bash
npm install
npm run tauri dev    # 启动桌面开发窗口
npm run tauri build  # 打包 Windows NSIS 安装包
```

### 发布新版本（GitHub Actions 自动构建签名与一键更新）
1. 在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中配置 Secret `TAURI_SIGNING_PRIVATE_KEY`（值为本机签名私钥内容）。
2. 更新 `package.json`、`src-tauri/Cargo.toml` 和 `src-tauri/tauri.conf.json` 中的版本号。
3. 推送代码与 Tag（如 `git tag v1.1.1 && git push origin v1.1.1`），`.github/workflows/release.yml` 会自动构建签名安装包并生成 `latest.json` 到 Releases。

---

## 🤝 Contributors

- **[Norlmanl](https://github.com/Norlmanl)** — 项目发起人、需求设计与产品决策
- **Google Gemini** — AI 协作开发（架构搭建、前后端代码实现与打包配置）

## 📄 License

[MIT](./LICENSE)
