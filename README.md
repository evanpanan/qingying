# 轻影 LightVid

喜欢的视频，留在你身边。

轻影提供视频下载、画面修复、格式转换和视频压缩，网页与桌面支持中文、英文与日文。

[在线使用](https://www.lightvid.app) · [English](https://www.lightvid.app/en) · [日本語](https://www.lightvid.app/ja) · [下载桌面版](https://github.com/evanpanan/qingying/releases/latest) · [开发指南](video-compressor/README.md) · [作者 Cooper](https://x.com/Yep_Cooper)

## 功能

| 工具 | 能做什么 |
| --- | --- |
| 视频下载 | 粘贴视频链接或分享文案，保存视频、音频与图集；支持 MP3、下载队列和失败重试 |
| [提取文案](https://www.lightvid.app/video-to-text) | 链接或本地视频识别人声，可编辑、复制和导出 TXT；有真实时间轴时支持 SRT |
| 画面修复 | 多区域、分时修补，预览与导出；提供高清增强、字幕及配音处理 |
| 格式转换 | MP4、MOV、MKV、WebM、MP3，支持批量处理与音频提取 |
| [AI 创作](https://www.lightvid.app/ai-studio) | [视频翻译](https://www.lightvid.app/guides/video-translation)、[智能切片](https://www.lightvid.app/guides/ai-video-clips)，Mac 版支持[音色复刻和配音生成](https://www.lightvid.app/guides/voice-cloning) |
| [视频压缩](https://www.lightvid.app/video-compressor) | 更换画质和分辨率后从原视频重新压缩，显示实际输出大小。[5、10、20 MB 压缩实测](https://www.lightvid.app/guides/compress-video-to-mb) |

转换和压缩在设备上进行。网页文案提取优先读取同语言字幕，否则仅音频发送至 DeepSeek 云端识别；密钥保留在服务器。下载需要联网，网页解析与媒体传输可能经过轻影服务；桌面文案提取仍在本机完成。

来自 CheeseCool 的视频链接可带入下载工具，确认后再解析；不会自动开始下载。

[Reduce video file size online](https://www.lightvid.app/en/video-compressor) · [Chinese to English dubbing](https://www.lightvid.app/en/guides/video-translation) · [中国語動画の英語吹き替え](https://www.lightvid.app/ja/guides/video-translation)

## 网页与桌面

| | 网页 | macOS 桌面版 |
| --- | --- | --- |
| 使用 | 浏览器打开即用 | Apple Silicon 安装包，内置媒体引擎 |
| 转换与压缩 | FFmpeg.wasm | 原生 FFmpeg，更适合大文件 |
| 画面与语音 | 按当前工具显示浏览器限制 | 原生处理及离线模型；部分增强功能有系统和硬件要求 |
| 保存 | 浏览器下载、支持设备的系统分享 | 本地保存、任务中心与文件清理 |

桌面“文件清理”支持安装包、下载视频和处理结果的搜索、筛选与批量移到废纸篓。旧版未记录位置的文件可手动添加，详见[文件管理](video-compressor/docs/FILE-MANAGEMENT.md)。

1.31.0 在 Mac 的「AI 创作」中加入音色工作室，可用本人或授权样本复刻音色、生成 WAV，并为中文视频生成保留音色的英文配音。需 Apple Silicon 和 macOS 14 或更新版本。模型按需下载，文件清理可单独移除，个人样本由用户选择是否保存到本机。

当前已验证 Mac 版为 **1.31.1**，支持自动减弱配乐和选取人声片段，内存至少 16 GB 时使用高精度复刻模型。安装包及更新记录以 [GitHub Releases](https://github.com/evanpanan/qingying/releases) 为准；源码中的候选版本不代表已经发布。

Windows x64 **1.31.0** · [EXE 安装包](https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_x64-setup.exe) · [MSI 安装包](https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_x64.msi)

Windows 任选一种安装包即可。当前版本没有 Authenticode 签名，系统可能显示“未知发布者”。从 1.31.0 起，轻影会自动检查新版，确认后下载并校验签名，再由你确认安装。EXE 和 MSI 分别沿用原安装方式。音色工作室仅支持 Apple Silicon Mac。 [安装包校验说明](video-compressor/docs/CODE-SIGNING.md)

macOS 应用内更新校验独立更新签名，安装需用户确认。应用使用临时签名，尚未通过 Apple 公证。Intel Mac 暂无已验证安装包。

平台覆盖不代表每条视频都可下载。登录、地区、风控、链接失效及 DRM 等条件仍会限制使用。仅下载自有或获授权内容；压缩和修补不保证无损或固定效果。

## 本地开发

需要 Node.js 22.12+、npm 和 Python 3.10+。从仓库根目录运行：

```bash
cd video-compressor
npm ci
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
npm run dev
```

访问 <http://localhost:1420>。Python 用于开发环境的解析服务，终端用户无需自行安装。
桌面构建还需 Rust、Tauri 系统依赖及原生引擎，见[开发指南](video-compressor/README.md)。

## 工程

- `video-compressor/`：当前网站与桌面应用，Vercel Root Directory。
- `video-compressor/api/`：解析、媒体代理与更新接口。
- `video-compressor/src-tauri/`：桌面后端与打包。
- `.github/workflows/`：发布、回归检查及维护流程。
- `website/`：历史静态网站，不是当前部署入口。

网站需要同时部署前端和服务函数，仅托管 `dist/` 无法提供完整下载能力。

## 维护与授权

每次成功发布后清理旧手动安装包，保留最新已验证版及一版回退；签名更新资源和构建仍需的底包单独保留。README 与存储至少每周检查一次。

依赖包含 React、Tauri、FFmpeg、yt-dlp 与本地模型，各自遵循对应许可证。包含 libx264 的 FFmpeg 分发须履行 GPL 义务，不能将整个分发包统一描述为 MIT。详见[第三方声明](video-compressor/THIRD_PARTY_NOTICES.md)。

文档核对：2026-12-02。

桌面版自动沿用 macOS 已配置的 HTTP/HTTPS 系统代理；YouTube 等平台需要电脑网络能够访问对应网站。

## 授权转写接口

新增供服务端调用的 Bearer 授权异步接口，支持任务查询、取消、幂等去重和调用方配额。原网页转写流程保留。详见 [接口文档](video-compressor/docs/TRANSCRIPTION-API.md)；部署记录包含真实音轨、鉴权、去重、取消和 Linux 打包验证。

## AI 创作

官网导航和 Mac 侧栏提供独立的 AI 创作工作区；可选择本地视频，或从下载结果直接带入素材。切换工具后保留正在运行的任务与成片。视频翻译生成中文转英文配音；智能切片保留原画面和原声。两者均不额外叠加字幕。无需编写提示词或编辑时间轴。

网页版视频翻译限 60 秒、200 MB；Mac 支持完整视频。详见 [AI 创作说明](video-compressor/docs/AI-STUDIO.md)。
