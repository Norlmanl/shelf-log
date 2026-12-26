# ShelfLog · 个人记录本

> **⚠️ 声明（Disclaimer）**
> - **本软件由 AI 制作完成**，采用 MIT 协议开源。
> - **本软件只是一个纯本地的个人记录软件**，所有条目、进度与封面均由用户自行手动填写与管理。
> - **本软件不加入、也不计划加入任何导入外部源、抓取或追踪爬虫网站 / 第三方资源站的开放能力**，不提供任何影视、漫画、小说或题库资源的在线播放、搜索或下载功能。

一款**纯本地、零联网依赖**的个人进度记录桌面软件，基于 **Tauri v2 + Rust + SQLite + React + TypeScript** 构建。

支持在同一套极简界面中统一记录 **影视剧、漫画、小说、习题 / Past Paper**。

## ✨ Version 1 核心特性

- **四大记录类型，一套配置驱动**：
  - **影视剧**（默认形式子分类：`全部` / `电视剧` / `电影` / `短剧` / `动画`）→ 季 / 集
  - **漫画** → 卷 / 话
  - **小说** → 卷 / 章
  - **习题 / Past Paper** → 套卷 / 题
  - **隐藏记录开关**：任意记录可在新建/编辑时勾选「设为隐藏记录」，默认不可见；按 `Ctrl + Shift + H` 开启后与正常记录一起参与筛选、搜索和排序（支持「仅看隐藏」筛选）。
- **跨形式题材筛选与标签管理**：支持按 `悬疑 / 动作 / 科幻 / 奇幻` 等题材跨电视剧、电影、动画联合筛选，支持「管理题材」自由新增、重命名或删除标签（自动同步所有关联作品）。
- **批量增删与封面导入**：支持 `+N / -N` 批量增删集数与 `-N季` 批量删季（含已读防误触确认）；封面支持本地选择、**联网搜封面**、粘贴图片链接以及 `Ctrl + V` 剪贴板贴图，导入后均保存在本地 `covers/`。
- **纯图形已读/未读状态（不靠颜色区分）**：
  - `○` 未读 / 未看
  - `◐` 部分已读（SVG 按完成比例实时填充）
  - `●` 全部已读
- **极简列表交互**：
  - 季数必填，集数选填（单季且无集数时不可展开，但可随时点 `+集` 补加）。
  - 支持 `+季 / -季 / +集` 快捷增减，每一季与每一集均可点 `×` 撤销误按。
  - **双击**季名或集名即可就地修改（`Enter` 保存，`Esc` 取消）。
  - 统一竖版封面占位框：有封面显示图片，无封面显示默认无图框架。
- **纯本地数据、自定义存储目录与清单回溯**：
  - 安装 `.exe` 时支持用户自由选择安装路径，并自动生成 `ShelfLog` 独立软件文件夹。
  - 软件内支持随时点击「**存储位置**」选择任意磁盘文件夹，软件会自动在其下生成 `ShelfLogData` 文件夹存放 `shelflog.db` 与 `covers/`，并自动迁移已有记录。
  - 支持导出 **CSV 清单（Excel 可读）**、**Markdown 清单** 与 **完整 JSON 备份（含封面）**，导入时可选「**合并导入**」或「**覆盖回溯**」。
- **连载状态与多维排序**：
  - 影视剧、漫画、小说、隐藏文件夹支持标注与筛选 `连载中 / 已完结 / 太监`（卡片标签单击即可快捷切换）。
  - 支持按 **时间 / 首字母（中英自然排序）/ 进度百分比** 升序或降序排列，自动记住上次排序偏好。
- **随系统自动切换明暗主题**：
  - 默认自动跟随 Windows / 系统深浅色设置实时变化，也支持在右上角手动切换 `跟随系统 / 浅色 / 深色`。
- **内置 `.exe` 一键自动更新**：
  - 基于 Tauri 官方 `tauri-plugin-updater` + GitHub Releases，发布新版本后，在软件右上角点一下「检查更新」即可自动下载、替换并重启完成升级。

## 🔄 如何开启 GitHub 自动打包与一键更新

1. 修改 `src-tauri/tauri.conf.json` 中的 `plugins.updater.endpoints`，将 `YOUR_GITHUB_USERNAME` 替换为你的 GitHub 用户名（以及实际仓库名）。
2. 在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中新增一个 Secret：
   - 名称：`TAURI_SIGNING_PRIVATE_KEY`
   - 内容：本机生成的私钥文件内容（默认位于 `~/.tauri/shelflog.key`）
3. 以后需要发布新版本时：
   - 更新 `package.json`、`src-tauri/Cargo.toml` 和 `src-tauri/tauri.conf.json` 里的版本号（例如 `1.0.1`）。
   - 推送 Tag：
     ```bash
     git tag v1.0.1
     git push origin v1.0.1
     ```
   - GitHub Actions（`.github/workflows/release.yml`）会自动构建签名安装包并生成 `latest.json` 到 Releases，已安装的 `.exe` 点一下「检查更新」就能一键升级。

## 🛠 技术栈与目录结构

```text
shelf-log/
├── src/
│   ├── config/categories.ts     # 4大分类、单位名、预设题材与表单提示词配置（扩展新分类只改这里）
│   ├── types/record.ts          # 数据结构与进度计算逻辑
│   ├── services/api.ts          # Tauri invoke 封装（附带浏览器 localStorage 降级预览）
│   ├── components/
│   │   ├── ProgressCircle.tsx   # ○ / ◐ / ● 纯图形进度组件
│   │   ├── CoverFrame.tsx       # 封面图与无图占位框架
│   │   ├── ItemModal.tsx        # 动态新建/编辑弹窗
│   │   └── RecordCard.tsx       # 列表卡片、展开、增删、双击改名
│   └── App.tsx
└── src-tauri/
    └── src/
        ├── models.rs            # Rust 数据结构定义
        ├── db.rs                # SQLite 建表、CRUD、封面文件托管与 JSON 备份
        └── lib.rs               # Tauri Commands 暴露层
```

## 🚀 本地开发与打包

### 前置环境
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- [Node.js](https://nodejs.org/) (LTS 18+)
- Windows 需安装 Visual Studio C++ Build Tools（Win10/11 已自带 WebView2）

### 运行开发模式（桌面窗口）
```bash
npm install
npm run tauri dev
```

### 打包桌面安装包（Windows `.exe` / `.msi` 等）
```bash
npm run tauri build
```

## 🤝 Contributors

- **[Norlmanl](https://github.com/Norlmanl)** — 项目发起人、需求设计与产品决策
- **Google Gemini** — AI 协作开发（架构搭建、前后端代码实现与打包配置）

## 📄 License

[MIT](./LICENSE)
