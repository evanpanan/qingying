# CheeseCool 授权转写 API v1

状态：后台已部署并完成真实音轨转写验证；官网统一地址随本次路由部署接通。现有网页 `/api/transcribe` 保持兼容，网页继续校验 Origin。新接口仅供服务端调用，不能把密钥放进前端代码。

## 请求

所有接口使用 `Authorization: Bearer <API_KEY>`，不需要 Origin。地址统一为 `https://www.lightvid.app/api/v1/transcriptions`。响应禁用缓存。

- `POST /api/v1/transcriptions`，JSON `{"url":"https://www.douyin.com/video/<VIDEO_ID>"}`。只接受原始 HTTPS 作品链接，不接受媒体直链、音频文件或网页分享文本。当前接收 YouTube、抖音、小红书、B站、快手、TikTok、Instagram、X 的主域/已列明短链。返回 HTTP 202、`id`、`status_url`、`reused`；用 `status_url` 查询。
- `GET /api/v1/transcriptions/{id}`：同一调用方的有效密钥才能查询。建议每 3 秒轮询。
- `DELETE /api/v1/transcriptions/{id}`：取消任务，重复取消安全。已完成任务保留完成状态；取消不保证撤回已发出的识别请求或退费。

```bash
# API_KEY 只从 CheeseCool 服务器的秘密环境变量读取，不写进日志或命令历史。
curl --request POST 'https://www.lightvid.app/api/v1/transcriptions' \
  --header "Authorization: Bearer ${API_KEY}" \
  --header 'Content-Type: application/json' \
  --header 'Idempotency-Key: cheesecool-video-<INTERNAL_ID>' \
  --data '{"url":"https://www.douyin.com/video/<VIDEO_ID>"}'
```

脱敏的任务结果结构（非真实识别结果，不代表实测准确率）：

```json
{
  "id": "<OPAQUE_TASK_ID>",
  "status": "completed",
  "stage": "completed",
  "processed_seconds": 30,
  "total_seconds": 30,
  "result": {
    "text": "<原始文案>",
    "language": "und",
    "language_source": "unavailable",
    "source": "speech_recognition",
    "timing": "none",
    "segments": null,
    "coverage": {
      "status": "complete",
      "ranges": [{"start": 0, "end": 30}],
      "duration_seconds": 30,
      "basis": "decoded_audio_ranges; no_word_timestamps"
    }
  },
  "error": null
}
```

## 结果含义

任务状态为 `queued`、`processing`、`completed`、`failed`、`cancelled`；阶段为 `resolving`、`preparing_audio`、`recognizing` 等。进度只返回真实处理秒数，无法确定总量时 `total_seconds=null`，不编造百分比。

优先匹配平台标注的原语言字幕，不能确认原语言时不随意选择英文轨。支持 VTT/SRT/JSON3；只保留真实字幕时间戳。字幕无法确认完整覆盖时 `coverage.status=unknown`，`ranges` 表示已返回字幕的时间范围。明显不完整的字幕继续走音频。

没有可用字幕则选择独立音频或最小媒体文件，本地 FFmpeg 解码，按最多 90 秒分段、两段并行识别。供应商只返回文本，因此语音结果 `segments=null`、`timing=none`；覆盖范围是实际处理的音轨范围，不能当作句子时间戳。未提供语言检测结果时 `language=und`，不能把界面语言或中文平台当成识别出的语言。

`coverage.status=complete` 表示整条已解码音轨均已处理，不承诺逐字准确率。失败任务可包含 `partial` 结果及真实已处理范围，调用方必须展示不完整状态。视频简介和标题不作为转写返回。

## 去重、费用和限制

同一调用方、相同 `Idempotency-Key` 至少在 24 小时窗口内复用任务。没有该头时按规范化原始 URL 和处理限制去重。请求键重复但参数不同返回 409 `IDEMPOTENCY_CONFLICT`。传新的请求键代表明确请求新任务，可能重新计费；失败/取消后不要自动换键重提。不同短链接与长链接未必能识别成同一视频，CheeseCool 应复用稳定的内部作品请求键。

原子 Workflow hook 在付费调用前阻止重复启动；不是进程内缓存。默认每调用方每 UTC 小时最多 10 个新任务、单视频 30 分钟、媒体最大 200 MiB。取消或启动不确定的任务也可能消耗任务配额，重复查询不消耗新任务配额。另有每实例每调用方每分钟 120 次 API 请求保护，返回 RATE_LIMITED；该请求速率保护不是全局配额。跨实例使用原子配额槽，不能通过换 IP 绕过。

只有确认拒绝执行的 `SERVICE_BUSY` 自动重试，最多两次。超时、连接中断或执行崩溃可能无法确认供应商是否计费，返回 `BILLING_OUTCOME_UNKNOWN`，`retryable=false`。没有供应商端幂等/查询能力时不承诺严格的外部计费 exactly-once。

主要错误：`UNAUTHORIZED`(401)、`NOT_FOUND`(404，含调用方不匹配)、`QUOTA_EXCEEDED`(429，附 Retry-After)、`LOGIN_REQUIRED`、`ACCESS_RESTRICTED`、`UNAVAILABLE`、`MEDIA_UNAVAILABLE`、`TIMEOUT`、`DURATION_LIMIT`、`MEDIA_TOO_LARGE`、`PROVIDER_BALANCE_LOW`。均返回 `{code,retryable,recovery}`。YouTube 等平台的服务器访问限制依然适用，授权 API 不会绕过这些限制。

任务在浏览器关闭后继续运行。当前 Workflow Hobby 的完成任务负载可读取至完成后约一天，调用方应立即保存结果；平台底层数据可能保留更久，不能声称一天后彻底删除。幂等窗口与结果可读期不同。生产升级使用当前部署承接新任务，已开始任务由其原部署继续处理。

## 密钥与运维

独立的 `transcription-service` Nitro/Workflow 项目部署；不迁移现有网站或 Python 解析器。不新增付费服务或自动升级套餐。

服务端秘密环境变量：

- `LIGHTVID_API_CLIENTS`：JSON 数组，例如 `[{"id":"cheesecool","keys":["<RANDOM_48_BYTE_KEY>"],"jobsPerHour":10,"maxDurationSeconds":1800}]`。
- `LIGHTVID_TASK_SECRET`：独立随机稳定密钥，用于任务 ID 签名、URL 加密和幂等哈希。更换会使旧任务 ID/加密数据不可用，不作为普通 API 密钥轮换手段。
- `LIGHTVID_TRANSCRIPTION_WORKER_KEY`：后台调用网站原始音频识别接口的独立密钥。
- 网站项目 `LIGHTVID_TRANSCRIPTION_WORKER_KEYS`：JSON 密钥数组，只用于后台识别，不与 CheeseCool 的外部调用密钥混用。
- 网站原有 `DEEPSEEK_API_KEY` 继续仅保存在网站项目。

轮换时在同一调用方 `keys` 中先加新钥、重新部署、切换 CheeseCool，再移除旧钥并重新部署；撤销可移除密钥或设 `enabled:false`。调用方 ID 保持不变，旧任务仍可用新钥查询。生产 API 仅在固定生产域名服务，历史部署地址不接受客户 API 请求，防止旧环境保留已撤销密钥。部署保护按后台 API 范围配置，不降低官网保护。

不记录 Authorization、请求正文、原链接或带签名媒体链接。Workflow 参数中的原链接及中间媒体元数据另行 AES-GCM 加密；幂等 hook 仅含 HMAC。媒体下载复用已有 DNS 固定与逐跳公网校验，不把签名 URL 放进代理查询串或 FFmpeg 命令行，临时文件最终删除。不要开启会采集请求正文/鉴权头的调试日志。

## 回归

静态/单元：`npm run check`、`npm test`（在 transcription-service 内）；原网页 `transcribe-api`、`server-esm`、`worker-auth`、`deployment` 测试。

真实构建：Linux `npm run build:vercel`，检查三个物理函数及两个指向 __server 的 API 别名、FFmpeg Linux x64 ELF 与实际编解码、每个未压缩函数小于 240 MiB。macOS 的普通构建不算 Linux 产物验证。

真实任务：本机已验证匿名 401、无 Origin Bearer 创建 202、同键复用 ID、查询、取消、取消后重复提交不重新执行、并发去重及进程重启后的任务/配额保留；真实抖音 `7677038564210756915` 成功读取并解码约 171.13 秒音轨，在缺少本机识别密钥时返回结构化 CONFIG_MISSING，没有付费请求。

## 2026-12-04 部署验证

- 后台项目 `lightvid-transcription`，HND1，Node 24。Linux CI 单元测试、真实本机 Workflow 集成、云端构建均成功。打包后的 FFmpeg 实际编解码通过；主任务函数 72.1 MiB，其余物理函数及 API 别名约 7.1 MiB，低于 240 MiB 安全预算。
- 原网页 12 项服务器鉴权/ESM/部署回归通过；网站生产构建通过。官网实测：无 Origin 的有效后台密钥进入音频校验（无效音频 400），匿名 403，错误密钥 401。
- 生产后台实测：匿名 401、错误密钥 401、有效密钥提交 202；真实抖音 `7677038564210756915` 完成约 171.131 秒音轨，返回 1109 字中文识别文本。覆盖范围 `[0,90]`、`[90,171.1310625]`，无虚构句子时间戳。供应商未提供语言检测字段，仍诚实返回 `und`，不依据文字外观伪称已检测语言。
- 完成后重复提交返回同一 ID、`reused=true`。线上取消及取消后重提使用独立验证请求键；取消结果和重复请求已验证。未声称逐字准确率或整条视频耗时基准。
- 用户明确批准 Production API 域名公开；项目使用 Standard Protection，预览及历史部署继续 SSO，历史地址实测 401。客户接口还固定校验生产 Host，拒绝历史环境直接访问。官网部署保护保持原样。
- 密钥在 Vercel Production 中以 sensitive 变量单独配置，未写入仓库；提供给 CheeseCool 的本机文件权限为 0600。调用方部署时单独配置其服务器秘密环境变量。

正式生产后台固定 Host 为 `lightvid-transcription-evans-projects-bcce81c7.vercel.app`；业务调用统一使用官网 `/api/v1/transcriptions`，不使用历史/分支部署 URL。客户端应保存结果；本次测试没有单独验证任务跨版本升级持续执行，依赖 Workflow 的版本固定执行机制，不能用本机进程重启测试代替这一项。
