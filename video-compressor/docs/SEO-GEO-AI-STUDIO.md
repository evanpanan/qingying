# AI 创作：SEO 与 GEO 校验

2026-12-06。面向真实功能，不将模型引用或搜索流量视为已发生。

- `/ai-studio` 与中英文、日文版本：标题、描述、静态 HTML、客户端和软件能力同步。视频翻译生成中文转英文配音；智能切片自动选连续片段。两者都不额外叠加字幕。原片已有画面文字不会自动去除。
- 页面下方只保留四条简短事实，主工作区不增加推广段落。`creation-content.ts` 同时驱动可见说明、JSON-LD featureList 和 llms.txt，减少描述漂移。
- 新增 `/guides/video-translation` 与 `/guides/ai-video-clips`，提供事实、使用步骤、字幕／音乐行为、网页限制和隐私说明。指南链接预选对应模式，但不自动开始处理。工具、指南、指南目录双向连接。
- 每个语言页面保留自引用 canonical、对应 hreflang 和统一 sitemap；新增指南使用实际更新日。继续提供中文站点地图及 URL 清单，支持无需注册的公开抓取发现。
- `/llms.txt`、`/en/llms.txt`、`/ja/llms.txt` 仅为可选公开导航索引，从相同事实和页面配置生成，不替代可抓取 HTML，不宣称搜索引擎或模型必然读取。
- SoftwareApplication 信息只描述实际功能、平台，不添加虚构评分、评论、下载量或未开放的目标语言，不承诺获得富结果。

官方依据：[Google 对生成式搜索的指导](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)仍强调可抓取、有用且事实一致的内容，没有必须新增的特殊 GEO schema；[软件结构化数据指南](https://developers.google.com/search/docs/appearance/structured-data/software-app)要求描述实际软件信息。本文不以添加索引文件推断排名或引用增长。

回归覆盖：能力、指南、机器索引的多语言一致性；页面正常静态渲染；无虚构评分；真实短片导出不增加字幕像素且保留原画面标记与音轨。Mac 实际打包回归使用包内引擎，浏览器测试的语音与选段输出使用替身，不向正式 PostHog 发测试事件。
