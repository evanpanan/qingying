# Search Console 重定向检查

核查时间：2026-12-19 UTC。修复前官网与 GitHub `main` 基线：`633325ee113e0dab82046a828d543d50bf115a60`。

## 告警与当前响应

12 月 17 日 03:02:13 UTC 的 Search Console 邮件为“网页会自动重定向”（Page with redirect），不是“重定向错误”（Redirect error）。已登录报告列出 2 个样本：

- `https://www.lightvid.app/en/ai-studio?mode=clip`
- `https://www.lightvid.app/ja/ai-studio?mode=clip`

核查时两个地址均直接返回 HTTP 200；各自只有一个 canonical，分别指向同语言、不带 `mode` 参数的 `/en/ai-studio` 和 `/ja/ai-studio`。三语 AI 创作的模式参数保留功能用途，不加入 sitemap。历史抓取的重定向原因不能由当前响应推断；没有证据据此认定当前页面仍无法索引，也不应为了让参数网址单独收录而制造重复页面。

报告地址：[受影响网址](https://search.google.com/search-console/index/drilldown?resource_id=https%3A%2F%2Fwww.lightvid.app%2F&item_key=CAMYCyAC)。没有点击“验证修正情况”，没有宣称 Google 已重新抓取或清除告警。

## 正常归一化

- `http://www.lightvid.app/...` → HTTPS：308。
- `https://lightvid.app/...` → `https://www.lightvid.app/...`：308，路径保留。
- 已配置的旧域名页面 → 正式域名同一路径：308。
- `/ja/ai-studio/`、`/en/ai-studio/index.html` → 对应无尾斜杠路径：308，最终 200，无循环。

这些来源地址不单独编入索引是正常行为。应检查最终地址，而不是删除正确的域名迁移规则。

## 确认并修复的独立风险

1. **首页响应依赖语言与 Cookie。** sitemap 和 `zh-CN` / `x-default` 指向 `/`，但英文、日文请求头或已保存的语言 Cookie 会使 `/` 返回 307。无这些条件时返回中文 200。这是可复现的 canonical 目标响应不稳定，并非已证实的本次邮件原因。移除 4 条语言协商跳转及其专用 Vary / private-cache 响应头；明确地址 `/`、`/en`、`/ja` 各自返回对应语言，仍可用地球按钮切换。不按爬虫 UA 特判。
2. **旧域名遗漏新增页面。** `qingying-rosy.vercel.app` 上的 AI 创作、视频翻译、智能切片和微信压缩指南返回 200，而不是原定的域名迁移。补齐这 4 个路径的三语规则，两种旧 host 均覆盖；apex 在平台层已经 308，配置也保持一致。只增加页面规则，不改 API、媒体资源、解析、下载或 AI 模式参数。

`build-seo.tsx` 当前生成逻辑无需改动：三语页面各有自身 canonical、互相对应的 `zh-CN` / `en` / `ja` / `x-default`，sitemap 只用 HTTPS 正式域名且不含参数。`robots.txt` 指向 `https://www.lightvid.app/sitemap.xml`；中文补充地图为 `https://www.lightvid.app/sitemap-zh.xml`。

## 验证与回归

- `tests/locale-routing.test.ts`：约束 canonical 地址不受语言头、Cookie 或 UA 跳转；从实际路由清单覆盖两种旧 host 的所有三语页面；回归两个 GSC 参数样本的元数据。
- `node --import tsx --test tests/locale-routing.test.ts tests/seo.test.ts tests/creation-entry.test.ts`：10 项通过。
- 完整仓库回归与生产构建通过；实际构建产物检查覆盖 51 个 sitemap 页面，各自 canonical、4 个 hreflang、HTML 语言与 XML 互相一致。
- `node scripts/check-seo-http.mjs` 为独立的真实 HTTP 检查，不属于模拟单元测试，也不执行网页脚本或发送 PostHog 事件。修复前准确检出 4 个首页 307 场景与 2 个旧域名遗漏样本；用于上线后再次验收。

参考：[Google 索引报告说明](https://support.google.com/webmasters/answer/7440203?hl=en)、[多语言网址与自动跳转](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites)。
