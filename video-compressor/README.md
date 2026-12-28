# 轻影应用开发指南

此目录为轻影网站与 Tauri 桌面应用的共同工程。

[项目介绍](../README.md) · [官网](https://www.lightvid.app) · [发行版本](https://github.com/evanpanan/qingying/releases) · [第三方声明](THIRD_PARTY_NOTICES.md)

## 当前状态

- 四个主工具：下载、修复、转换、压缩。文案提取位于下载流程中。
- 网站与桌面支持中英日三语，语言切换保留输入和任务。
- 当前已验证的 macOS Apple Silicon 发行版为 **1.31.1**。候选源码版本与已发布安装包分开核验。
- 桌面文件清理管理安装包、下载与结果文件；新输出自动登记，旧文件可手动添加。[范围与清理行为](docs/FILE-MANAGEMENT.md)。
- Windows x64 **1.31.0** · [EXE 安装包](https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_x64-setup.exe) · [MSI 安装包](https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_x64.msi)。自动检查更新，安装前校验 Tauri 签名并由用户确认。安装包暂未签署 Authenticode。Intel Mac 暂无已验证安装包。 [安装包校验说明](docs/CODE-SIGNING.md)
- Windows 验收使用 GitHub 托管的 Windows 虚拟机，核对构建来源与 SHA-256，检查安装、主窗口响应、随包引擎下载与转码、退出及卸载。详见[验收工作流](../.github/workflows/windows-distribution.yml)和[版本清单](scripts/windows-release.json)。
- 网站使用真实页面预渲染、canonical / hreflang 和站点地图；搜索收录与流量须以搜索平台数据为准。

## Windows 签名更新

1. 先发布同版本 Mac 安装包和 `latest.json`。将 Windows 构建提交、运行编号、产物编号、压缩包和两个安装包的 SHA-256 固定到 `scripts/windows-release.json`。
2. 在 main 推送以 `release(windows): ` 开头、触及验收工作流所列路径的提交。两种安装包分别通过验收后，工作流以 `TAURI_SIGNING_PRIVATE_KEY` 对已核对的文件和版本签名，并验证公钥、原文件名和版本。安装包、签名和 `latest-desktop.json` 按顺序发布。不要覆盖已发布的同名文件。
3. `/api/update` 优先读取同一版本的联合清单。Windows 按 `windows-x86_64-nsis` 或 `windows-x86_64-msi` 选择安装包。联合清单尚不可用时，保留 Mac 原有的 `latest.json` 路径。
4. 将实际接口响应保存为 `latest-desktop.json` 并与对应的两个原名安装包放到同一目录。设置 `LIGHTVID_WINDOWS_RELEASE` 为该目录，执行 `cargo test --manifest-path src-tauri/Cargo.toml --test windows_update -- --ignored`，通过 Tauri 验证升级、版本不匹配、篡改拒绝与同版不提示。测试不会运行安装包。

## Mac 本地音色（1.31.1）

Apple Silicon 和 macOS 14 起可用。AI 创作中的音色工作室支持授权样本复刻、三种原创音色和 WAV 导出。视频翻译默认配音不变，可选保留原音色。仅勾选保存后，才将参考录音片段或生成的样本及文字存入本机音色库。只使用本人或明确获授权的声音。

- 提取时在所选范围的前 30 秒内自动减弱配乐、选取 3–15 秒人声。已保存的样本保持原样。
- 16 GB 及以上内存使用 1.7B 8 位复刻模型，首次约 3.15 GB，从 0.6B 版升级约 2.42 GB。其他设备使用轻量版，首次约 1.76 GB。原创音色约 2.36 GB。已有另一模型时复用相同资源。识别与翻译使用原有独立模型缓存，首次使用另需下载。
- 模型在应用数据目录的 `voice-models/{clone,design}`，样本在 `voice-models/samples`。文件清理按模型独占空间提示可释放大小，删除模型保留样本，删除样本请使用音色工作室。
- Mac 构建需 Swift 6.3+，通过 `node scripts/build-native-voice.mjs` 编译固定版本的本地引擎。模型不随包发布。下载清单在 `desktop-ai/voice-models.json`，MLX Metal 组件版本需与 Swift 包内 MLX 对齐。使用 `node --import tsx --test tests/local-voice.test.ts` 做离线回归。

## Web 开发

需要 Node.js 22.12+、npm、Python 3.10+。以下命令在本目录执行：

```bash
npm ci
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
npm run dev
```

Windows PowerShell 激活环境可用 `.\.venv\Scripts\Activate.ps1`，并将 `LIGHTVID_PYTHON` 指向虚拟环境的 Python。

开发地址为 <http://localhost:1420>。Vite 中间件提供 `/api/extract` 与 `/api/proxy`；需要指定解释器时设置 `LIGHTVID_PYTHON`。
`npm run preview` 只预览静态构建，不提供完整解析后端。

`npm run build` 会先检查部署配置；发布前用 `npm run check:deployment:build` 校验真实函数包。两者区别及运行条件见[发布前校验](docs/DEPLOYMENT-CHECKS.md)。

CheeseCool 可通过 `/video-downloader?from=cheesecool&url=…` 带入公开作品链接。仅预填输入，不自动解析或下载；页面接收后清除地址中的原链接。

网页文案提取优先读取同语言字幕，否则使用 DeepSeek 云端识别；仅发送音频，密钥保留在服务器。[实现与验证记录](docs/CLOUD-TRANSCRIPTION.md)。

## 处理约束

- 下载解析使用自运行引擎；抖音、小红书等有专用处理路径。推荐目录不是白名单，不保证每条链接可用。
- 网页媒体下载、转换和普通视频导入受 500 MB 上限及浏览器资源限制；语音处理受 200 MB 等工具限制，以当前界面及处理代码为准。
- 浏览器编码串行执行，下载有独立队列；切换工具保留任务，刷新或关闭网页会中断未完成任务。
- 网页与桌面压缩完成后，更换画质或分辨率即可从原视频重新压缩，无需重新添加文件。
- 原文件保持不变，结果另存。压缩可能增大文件；修补、机器翻译与语音识别可能存在误差。
- 桌面使用原生引擎和固定工作台。AI 2× 增强需要受支持的 macOS 26 设备，通用修复与原生修复能力不同，不混同质量或输出限制。
- 签名更新、Apple 开发者签名与 Apple 公证是不同机制。当前应用临时签名、未公证。

## 桌面开发与发布

需要 Rust stable、Tauri 系统依赖，以及匹配目标架构的 FFmpeg、独立解析引擎和 Node.js，放在 `src-tauri/binaries/`。
解析引擎必须由 `scripts/ytdlp_entry.py` 打包，保留轻影专用解析与网络校验，不能直接换成通用发行版。
不要复制依赖本机 Homebrew 动态库的可执行文件作为便携引擎。

```bash
npm run tauri:dev
```

发布还需 Python 3.12、原生模型转换工具和更新签名密钥。工具及固定依赖以[macOS 发布工作流](../.github/workflows/desktop-macos.yml)为准。
模型准备由 `scripts/prepare-desktop-ai.mjs` 处理，生成资源不提交仓库。

```bash
npm run release:macos
```

该命令构建、临时签名并严格校验 App，生成 DMG、PKG 和签名更新资源。输出使用打包配置中的版本号，不手写旧版本路径。

工作流检查安装、更新签名、媒体引擎、实际处理结果及应用启动，全部通过后发布至 Releases。`TAURI_SIGNING_PRIVATE_KEY` 只存于发布环境，不提交源码。
官网安装链接仅在对应安装包发布并验证后更新。

## 回归检查

分别执行并检查结果：

```bash
npm test
npm run lint
npm run build
npm run test:extract
cargo test --manifest-path src-tauri/Cargo.toml
```

Python 测试需要 `requirements.txt`；Rust 与打包测试需要桌面依赖。部分镜像缺少历史安装包时，应记录缺失并由完整仓库验收，不能伪造空安装包或削弱测试。

`scripts/test-media-results.ts` 使用自制带音轨和旋转信息的样片验证五种转换格式、解码、方向与原文件保留；发布流程使用最终安装包内的引擎重复检查。
产品变更遵守 [AGENTS.md](AGENTS.md) 和 [产品准则](docs/PRODUCT-GUIDELINES.md)，检查中英文、手机布局、键盘焦点、停止重试和任务保留。

## 网站部署

- Vercel Root Directory：`video-compressor`；构建命令 `npm run build`。
- 前端输出 `dist/`，同时部署 `api/`、Python 引擎、依赖及 `vercel.json`。
- Python 函数通过 `excludeFiles` 排除安装包和前端资源；不要删除解析器所需源码。
- 当前主域名：<https://www.lightvid.app>。
- 站点地图：`/sitemap.xml`；中文补充 `/sitemap-zh.xml`、`/urls-zh.txt`。
- Google Search Console 已由所有者验证并提交站点地图；百度、搜狗未验证，不宣称已接通其主动提交通道。

## 存储维护

成功发布后的清理任务使用 `scripts/prune-release-storage.mjs`：

- 保留最新已验证版和一版回退的完整安装包。
- 清理更早的手动 DMG / PKG 和重复的大体积构建附件。
- 保留旧客户端可能继续使用的签名更新包、签名及清单。
- 诊断截图仅保留 3 天。

仓库内 `public/downloads/轻影_1.3.1_aarch64.dmg` 仍作为构建引擎底包，必须保留。1.0.0–1.3.0 的旧包已从当前树移除；部署测试只用安装包路径验证排除规则，不要求旧文件存在。历史静态站点仍引用 `website/downloads/轻影_1.0.0_aarch64.dmg`，暂保留。
删除当前树中的二进制不会自动缩小 Git 历史；不在日常维护中重写历史。
README、Releases、Actions 附件及仓库大文件至少每周核对一次；详细策略见[维护记录](docs/MAINTENANCE.md)。

## 代码入口

| 路径 | 职责 |
| --- | --- |
| `src/WebApp.tsx`、`src/components/DesktopApp.tsx` | 网页与桌面外壳 |
| `src/components/DownloadTool.tsx` | 下载、队列及文案入口 |
| `src/pages/Cleanup.tsx` | 修补、增强、字幕配音 |
| `src/pages/Convert.tsx`、`src/components/Compressor.tsx` | 转换与压缩 |
| `src/i18n/`、`src/seo/` | 语言、页面路由与搜索元数据 |
| `lightvid_engine.py`、`lightvid_douyin.py`、`lightvid_xiaohongshu.py` | 共用解析引擎 |
| `src-tauri/src/`、`src-tauri/helpers/` | 原生处理、下载、更新与存储 |

版本历史见 GitHub Releases 和 Git 历史；README 只维护当前状态。

文档核对：2026-12-02。

桌面版自动沿用 macOS 已配置的 HTTP/HTTPS 系统代理；YouTube 等平台需要电脑网络能够访问对应网站。

## 授权转写接口

新增供服务端调用的 Bearer 授权异步接口，支持任务查询、取消、幂等去重和调用方配额。原网页转写流程保留。详见 [接口文档](docs/TRANSCRIPTION-API.md)；部署记录包含真实音轨、鉴权、去重、取消和 Linux 打包验证。

## AI 创作

官网导航和 Mac 侧栏提供独立的 AI 创作工作区；可选择本地视频，或从下载结果直接带入素材。切换工具后保留正在运行的任务与成片。视频翻译生成中文转英文配音；智能切片保留原画面和原声。两者均不额外叠加字幕。无需编写提示词或编辑时间轴。

网页版视频翻译限 60 秒、200 MB；Mac 支持完整视频。详见 [AI 创作说明](docs/AI-STUDIO.md)。
