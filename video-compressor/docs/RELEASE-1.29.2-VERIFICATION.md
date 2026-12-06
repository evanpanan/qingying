# macOS 1.29.2 发布与自动更新验收

验证日期：2026-12-06（Asia/Shanghai）。

- 修复提交：937e59e40d948e3c83d4693dad92d5bfe3472f25。
- 安装包源码：27b250ad08c12d65adfb3fc9e347093547b0853b，直接以该修复提交为父提交。
- 发布工作流：https://github.com/evanpanan/qingying/actions/runs/47634155028；构建、签名、验收、发布和存储清理均成功。
- 发布地址：https://github.com/evanpanan/qingying/releases/tag/v1.29.2 。安装包、更新归档、签名与 latest.json 均已上传。
- 原有流水线通过安装器/媒体回归及真实发布归档签名验证，包含拒绝篡改、版本绑定和保留用户数据的原生更新测试。
- 使用与桌面一致的 tauri_plugin_updater 原生组件，mock App 当前版本设为 1.29.1，真实请求两条配置中的更新地址。两次 check() 均返回 current_version=1.29.1、version=1.29.2，下载地址匹配固定发布归档且包含签名。未替换本机已安装 App。
- 官网 https://www.lightvid.app/api/update 返回 1.29.2，Cache-Control 为 no-store, max-age=0；GitHub latest.json 备用地址同样返回 1.29.2。两条清单引用的归档均返回 HTTP 200、383626589 字节。
- 未向正式 PostHog 发送测试事件；没有手工触发 Vercel 部署，官网链接通过 GitHub 推送自动更新。
