# 匿名产品统计验证

官网页面访问看 Cloudflare Web Analytics。PostHog 只记录产品操作，没有发送 `$pageview` 或 `$session_id`。随机 ID 只在当前页面或桌面渲染进程内复用，无法据此统计独立用户或跨日留存。

## 只读检查

在 `video-compressor` 下执行，使用 Node.js 24 和已安装的锁定依赖。第一条命令模拟请求，第二条只读正式配置且不输出项目令牌。

```sh
node --import tsx --test tests/analytics-*.test.ts tests/usage-events.test.ts
curl -fsS https://www.lightvid.app/api/analytics-config | jq -e '{enabled,host,tokenValid: ((.token // "") | test("^phc_[A-Za-z0-9_-]+$"))} | select(.enabled == true and .tokenValid and (.host == "https://us.i.posthog.com" or .host == "https://eu.i.posthog.com"))'
```

生产环境中，用户关闭统计时跳过配置和事件。已在途的配置返回后会复查开关。启动和操作共享同一个配置请求，超时为 4 秒。网络错误、超时、JSON 解析失败、HTTP 408/425/429 或 5xx 后，下一次操作可在冷却期结束后重试配置。间隔依次为 30、60、120、240 秒，之后每次 300 秒。成功配置、明确关闭、无效令牌或域名及其他非暂时 HTTP 错误均缓存到页面或进程结束。

事件 POST 使用 4 秒超时，不重试，不补传。关闭统计、网络或拦截器都可能使事件缺失。开始与完成独立计数，没有任务 ID，跨时间窗口或漏报时两者可能不相等。

## PostHog 看板

按项目时区选择日期。用总事件次数统计，每日趋势分别展示「功能开始」和「功能完成」。以下 HogQL 用于支持 `{filters}` 的 PostHog SQL 图表。

### 功能使用量

网页版与桌面版的开始和完成次数，两个事件独立计数。

```sql
SELECT properties.feature AS `功能`,
  properties.source AS `来源`,
  countIf(event='功能开始') AS `开始次数`,
  countIf(event='功能完成') AS `完成次数`
FROM events
WHERE {filters} AND event IN ('功能开始','功能完成')
GROUP BY `功能`, `来源`
ORDER BY `开始次数` DESC
LIMIT 1000
```

### 功能成功率

成功 ÷（成功 + 失败）。取消单列，没有有效结果时留空。

```sql
SELECT properties.feature AS `功能`,
  properties.source AS `来源`,
  round(100.0 * countIf(properties.outcome='成功') / nullIf(countIf(properties.outcome IN ('成功','失败')),0),2) AS `成功率百分比`,
  countIf(properties.outcome='成功') AS `成功`,
  countIf(properties.outcome='失败') AS `失败`,
  countIf(properties.outcome='取消') AS `取消`
FROM events
WHERE {filters} AND event='功能完成'
GROUP BY `功能`, `来源`
ORDER BY `失败` DESC, `成功` DESC
LIMIT 1000
```

### 成功任务耗时

单位为秒。只统计有有效耗时的成功操作，样本少时谨慎解读 P95。

```sql
SELECT properties.feature AS `功能`,
  properties.source AS `来源`, count() AS `样本数`,
  round(quantile(0.5)(toFloat(properties.duration_ms))/1000,2) AS `P50秒`,
  round(quantile(0.95)(toFloat(properties.duration_ms))/1000,2) AS `P95秒`
FROM events
WHERE {filters} AND event='功能完成' AND properties.outcome='成功' AND toFloat(properties.duration_ms) BETWEEN 0 AND 86400000
GROUP BY `功能`, `来源`
ORDER BY `样本数` DESC
LIMIT 1000
```

### Mac 安装包点击

仅计官网安装包链接点击。零表示未收到事件，无法确认下载或安装。

```sql
SELECT countIf(properties.format='pkg') AS PKG,
  countIf(properties.format='dmg') AS DMG, count() AS `总点击`
FROM events
WHERE {filters} AND event='桌面版下载点击' AND properties.source='网页版'
LIMIT 1
```

### 版本分布

按功能开始次数计算各端内的版本占比。网页版为站点构建版本，桌面版为应用版本。

```sql
SELECT properties.source AS `来源`,
  properties.app_version AS `版本`, count() AS `开始次数`,
  round(100.0*count()/sum(count()) OVER (PARTITION BY properties.source),2) AS `端内占比百分比`
FROM events
WHERE {filters} AND event='功能开始'
GROUP BY `来源`, `版本`
ORDER BY `来源`, `开始次数` DESC
LIMIT 10000
```

「下载视频」等功能完成事件衡量产品内的操作。「桌面版下载点击」只匹配官网中受信任的 GitHub Release 安装包链接点击。直接访问 GitHub、更新器下载或安装完成均不能由此推算。

「智能切片」可单独观察。AI 创作的视频翻译与画面修复共用「英文字幕和配音」事件，不能仅凭该名称拆分入口。耗时按 100 毫秒取整，范围为 0 至 24 小时。字段和事件以 `src/lib/usage-events.ts` 和 `src/lib/product-analytics.ts` 为准。
