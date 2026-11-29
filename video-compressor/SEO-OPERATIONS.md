# 轻影网站统计与搜索收录

正式地址：https://www.lightvid.app

## 免费网站统计

Cloudflare Web Analytics 的公开站点 token 配置在 `src/seo/analytics.ts`，也可通过构建环境变量 `VITE_CLOUDFLARE_ANALYTICS_TOKEN` 覆盖。它不是 API 密钥。只在正式网站的生产构建加载，不在桌面端、本地开发和预览域名加载。不上传输入框、文件、文案或本地历史；仅使用官方页面访问和性能统计。

数据在站点所有者的 Cloudflare 账号 → Web Analytics 中查看。浏览器广告拦截、网络限制会使统计少计，因此不能把统计值当作完整访问日志。不要同时开启 Cloudflare 自动脚本注入和手动代码，以免重复统计。

## SEO 页面

`src/seo/routes.ts` 是页面地址、标题、摘要和简短使用方法的共同来源。`scripts/build-seo.tsx` 在网页构建时生成初始 HTML、规范链接、分享标签、结构化数据、robots.txt、sitemap.xml 和真实 404 页面。相同说明也展示在实际网页中，不使用仅给搜索引擎看的隐藏内容。

工具使用独立路径；旧的 `#download`、`#cleanup`、`#convert`、`#compress` 链接继续工作。切换页面保留已挂载的任务组件。本地视频文案/历史仍为次级入口，不增加主导航。

网站功能页面：
- `/video-downloader` 视频下载
- `/video-to-text` 从视频链接提取语音文案，共用下载工具
- `/video-repair` 去字幕、水印与画面增强
- `/video-converter` 格式转换
- `/video-compressor` 视频压缩

网页与桌面共用构建，但 Tauri 构建不生成网站 SEO 文件，也不会加载统计脚本。这批是网站更新，不需要重新打包桌面安装程序。

## 搜索引擎后台（需站点所有者完成验证）

1. 在 Google Search Console 添加 `https://www.lightvid.app/`，按提示完成网址前缀验证，再提交 `https://www.lightvid.app/sitemap.xml`。
2. 在 Bing Webmaster Tools 添加同一站点并提交同一 sitemap；可从已验证的 Search Console 导入。
3. 面向中国用户，可在百度搜索资源平台添加站点并提交同一 sitemap（开放方式以该账号后台为准）。

如果验证要求 HTML 标签或验证文件，把后台生成的精确标签/文件交给维护者部署。不要伪造验证值。上线 sitemap 只帮助发现页面，不代表已经收录，更不保证排名。

后续根据搜索后台真实的展示、点击、搜索词，优先改进用户实际搜索的功能说明。避免批量堆砌近似关键词页、伪造评价或为了关键词增加冗长文案。
