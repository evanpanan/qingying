# 发布前校验

基线：`00f80252d13126bc6d0e9768d98dd4d88b921ae2`。无需新增服务或依赖，不修改产品界面。

## 静态检查

```sh
npm run check:deployment
node --test tests/deployment.test.ts
```

使用 Node.js 24。`npm run build` 的 prebuild 和 Web deployment validation 工作流自动运行静态检查。
检查 functions 每条精确路径或 glob 至少匹配一个真实 API 入口、API 入口与已审核清单一致、每个 Python 函数具有资源排除规则，以及配置/构建命令是否残留诊断项。
新增正式接口时同步修改 `scripts/check-deployment.mjs` 的 productionEntries 清单。
这不证明依赖已成功打包，也不证明函数包未超限。回归测试中的稀疏大文件只是测试校验器，不是真实函数构建。

## 真实构建与体积检查

在已安装并认证 Vercel CLI、已关联项目并具有所需构建配置的 Linux 环境执行：

```sh
npm ci
npm run check:deployment:build
```

该命令先做静态检查，删除旧 `.vercel/output`，再运行 `vercel build`。
只有构建成功后，才读取新的 `.vercel/output/functions/**/*.func` 和 `.vc-config.json`：

- 核对产物函数清单；缺失产物、空清单、额外接口、未知 runtime、坏链接和循环链接均失败。
- 逐个函数递归统计未压缩文件字节数，包括符号链接目标；不同函数分别计算，不以磁盘占用、压缩包或源码大小代替。
- Python 预算 480,000,000 字节；Node/Bun 预算 230,000,000 字节，分别低于平台 500 MB / 250 MB 限制，保留余量。
- 输出每个函数的大小、预算和最大的五个文件；超预算返回非零退出码。

检查已有构建产物可用 `node scripts/check-deployment.mjs --output .vercel/output`，但该命令本身无法证明产物来自当前提交。
发布流水线应调用 `npm run check:deployment:build`，成功后再发布同一份 prebuilt 产物；不要在检查后重新构建再部署。
现有 Git 集成发布不会被独立 GitHub 检查自动阻止；本补丁不改生产发布方式，也不配置凭据或触发部署。

本地缺少 CLI、关联配置或构建输出时，真实检查明确失败，不标记为通过。现有静态 CI 不需要任何密钥，也不会下载生产环境变量。

参考：[Vercel 函数体积限制](https://vercel.com/docs/functions/limitations)、[Build Output API](https://vercel.com/docs/build-output-api/primitives)。
