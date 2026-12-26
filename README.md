# ShelfLog · 个人记录本

> **⚠️ 声明（Disclaimer）**
> - **本软件由 AI 制作完成**，采用 MIT 协议开源。
> - **本软件只是一个纯本地的个人记录软件**，所有条目、进度、备注与封面均由用户自行管理并存储在本地。
> - **本软件不加入、也不计划加入任何导入外部源、抓取或追踪爬虫网站 / 第三方资源站的开放能力**，不提供任何影视、漫画、小说或题库资源的在线播放、追更抓取或下载功能。（联网能力仅限用户主动点击「联网搜封面」或「检查更新」时触发，导入的封面仍完整保存在本地。）

一款**本地优先、极简克制**的个人进度记录桌面软件，基于 **Tauri v2 + Rust + SQLite + React + TypeScript** 构建。

支持在同一套界面中统一记录 **影视剧、漫画、小说、习题 / Past Paper**。

👉 **直接下载 Windows 安装包**：前往 [Releases 页面](https://github.com/Norlmanl/shelf-log/releases/latest) 下载最新版 `ShelfLog_x.x.x_x64-setup.exe`（安装包仅 ~4 MB）。

---

## ✨ 核心特性（当前版本 `v1.0.3`）

- **四大记录类型，一套配置驱动**：
  - **影视剧**（形式子分类：`全部` / `电视剧` / `电影` / `短剧` / `动画`）→ 季 / 集
  - **漫画** → 卷 / 话
  - **小说** → 卷 / 章
  - **习题 / Past Paper** → 套卷 / 题
- **记录级「隐藏」属性（`Ctrl + Shift + H`）**：
  - 任意记录在新建或编辑时均可勾选 **「设为隐藏记录」**，默认完全不可见且不参与搜索统计。
  - 按 **`Ctrl + Shift + H`** 切换显示/隐藏；开启后隐藏记录会直接出现在各自原本的分类中，与正常记录一起参与筛选、搜索和排序，顶部支持一键切换 **「仅看隐藏」**。
- **跨形式题材筛选与标签管理（「管理题材」）**：
  - 支持按 `悬疑 / 动作 / 科幻 / 奇幻` 等题材跨电视剧、电影、动画联合筛选。
  - 点击 **「管理题材」** 可自由新增、重命名或删除任意题材（含预设与自建），修改或删除后**自动同步更新所有关联作品**（重名自动合并去重，删除前提示关联条数）。
- **纯图形已读/未读状态（不靠颜色区分）**：
  - `○` 未读 / 未看 · `◐` 部分已读（SVG 按完成比例实时填充）· `●` 全部已读
  - 状态栏支持按 `全部 / 未读 ○ / 进行中 ◐ / 已读 ●` 一键筛选。
- **作品连载状态与多维排序**：
  - 影视剧、漫画、小说支持标注与筛选 `连载中 / 已完结 / 太监`（不靠颜色，以虚线框/实线框/斜线区分；卡片标签**单击即可快捷循环切换**；习题分类自动隐藏该项）。
  - 支持按 **时间 / 首字母（中英拼音+数字自然排序）/ 进度百分比** 升序或降序排列，自动记住上次排序偏好，条目右侧同步显示具体进度百分比。
- **极简列表交互与批量操作**：
  - 季数必填，集数选填（单季且无集数时不可展开，但可随时点 `+集` 补加）。
  - 支持 `+季 / -季 / -N季` 与 `+集 / +N / -N` 快捷及批量增删（删除含已读记录的集或非空季时会弹出确认防误删）。
  - **双击**主标题、季名或集名均可就地修改（`Enter` 保存，`Esc` 取消）；支持选填**备注 / 简评**（可搜索）。
- **封面导入与大图预览**：
  - 统一竖版封面占位框（无图显示默认无图框架），**点击封面缩略图可查看大图**。
  - 新建与编辑弹窗支持 4 种导入方式：本地选图、**联网搜封面**、粘贴图片链接、以及弹窗内直接 **`Ctrl + V` 粘贴剪贴板图片**，导入后全部保存在本地 `covers/` 目录。
- **纯本地数据、自定义存储目录与清单回溯**：
  - 安装 `.exe` 时可自由选择安装路径，自动生成 `ShelfLog` 独立文件夹。
  - 软件内点击 **「存储位置」** 可随时指定任意磁盘目录，自动创建 `ShelfLogData` 文件夹并迁移 `shelflog.db` 与 `covers/`。
  - 点击 **「清单 / 备份」** 可导出 **CSV 清单（Excel 可读，UTF-8 BOM）**、**Markdown 清单** 与 **完整 JSON 备份（含封面）**，带 **「包含隐藏记录」** 隐私开关；导入 `.csv` / `.json` 支持 **「合并导入」** 或 **「覆盖回溯」**。
- **随系统切换明暗主题 & 一键自动更新**：
  - 默认自动跟随 Windows 深浅色设置实时变化，也可在右上角切换 `跟随系统 / 浅色 / 深色`。
  - 内置 Tauri 官方 `tauri-plugin-updater`，点击右上角 **「检查更新」** 即可自动下载、覆盖并重启完成升级。

---

## ⌨️ 常用快捷键与交互

| 操作 | 效果 |
| :--- | :--- |
| `Ctrl + Shift + H` | 全局切换显示 / 隐藏所有「隐藏记录」 |
| 弹窗内 `Ctrl + V` | 直接将剪贴板中的图片粘贴为封面 |
| **双击** 主标题 / 季名 / 集名 | 就地修改名称（`Enter` 保存，`Esc` 取消） |
| **单击** `○ / ◐ / ●` 图标 | 切换单集 / 整季 / 整部作品的已读状态 |
| **单击** 连载状态标签 | 循环切换 `连载中 → 已完结 → 太监` |
| **单击** 封面缩略图 | 弹出大图预览 |

---

## 🛠 技术栈与目录结构

```text
shelf-log/
├── src/
│   ├── config/categories.ts       # 4大分类、单位名、连载状态与表单提示词配置
│   ├── hooks/useTheme.ts          # 跟随系统明暗主题 Hook
│   ├── types/record.ts            # 数据结构与进度计算逻辑
│   ├── services/api.ts            # Tauri invoke 封装（含浏览器 localStorage 降级）
│   ├── utils/listTransfer.ts      # CSV / Markdown 清单导出与 CSV 解析导入
│   ├── components/
│   │   ├── ProgressCircle.tsx     # ○ / ◐ / ● 纯图形进度组件
│   │   ├── CoverFrame.tsx         # 封面图与无图占位框架（支持大图预览）
│   │   ├── ItemModal.tsx          # 新建/编辑弹窗（含联网搜封面、URL/Ctrl+V 贴图、隐藏开关）
│   │   ├── GenreManagerModal.tsx  # 题材管理弹窗（改名/删除并全作品同步）
│   │   ├── ListTransferModal.tsx  # 清单导出与合并/覆盖回溯导入弹窗
│   │   ├── RecordCard.tsx         # 列表卡片、展开、批量增删、双击改名
│   │   └── UpdateButton.tsx       # 一键检查更新与自动重启升级按钮
│   └── App.tsx
└── src-tauri/
    └── src/
        ├── models.rs              # Rust 数据结构定义
        ├── db.rs                  # SQLite 自动迁移、CRUD、题材同步、封面托管与备份
        ├── cover_search.rs        # 联网封面搜索与本地下载转存
        └── lib.rs                 # Tauri Commands 暴露层与自定义数据目录管理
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
3. 推送代码与 Tag（如 `git tag v1.0.4 && git push origin v1.0.4`），`.github/workflows/release.yml` 会自动构建签名安装包并生成 `latest.json` 到 Releases。

---

## 🤝 Contributors

- **[Norlmanl](https://github.com/Norlmanl)** — 项目发起人、需求设计与产品决策
- **Google Gemini** — AI 协作开发（架构搭建、前后端代码实现与打包配置）

## 📄 License

[MIT](./LICENSE)
