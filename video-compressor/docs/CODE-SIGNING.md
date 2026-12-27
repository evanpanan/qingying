# Windows 安装包与更新签名

轻影 Windows 1.31.0 的 EXE 和 MSI 尚未使用 Windows 发布者证书签名。系统可能显示“未知发布者”。应用内更新会校验独立的 Tauri 签名。

## 核对安装包

从[官网](https://www.lightvid.app/#desktop)或 [GitHub Releases](https://github.com/evanpanan/qingying/releases) 下载。在下载目录打开 PowerShell，按安装包类型运行其中一条命令。

```powershell
Get-FileHash -Algorithm SHA256 .\LightVid_1.31.0_x64-setup.exe
Get-FileHash -Algorithm SHA256 .\LightVid_1.31.0_x64.msi
```

把完整结果与 [1.31.0 发布清单](https://github.com/evanpanan/qingying/blob/557d9e1a0ed808727bb3e6fe632686759fa9d086/video-compressor/scripts/windows-release.json) 中对应的 `approved.exe` 或 `approved.msi` 比对。不一致时停止安装。哈希相同只说明文件与清单一致，无法证明发布者身份。

## 发布检查

- [Windows 构建](https://github.com/evanpanan/qingying/actions/workflows/desktop-windows.yml)从仓库源码生成 EXE 和 MSI。发布清单固定源码提交、构建编号、产物编号、压缩包和两份安装包的 SHA-256。
- [安装验收](https://github.com/evanpanan/qingying/actions/workflows/windows-distribution.yml)在独立的 Windows 虚拟机中运行。安装前检查文件哈希和声明的发布者签名状态。安装后检查应用版本、窗口响应、媒体处理和卸载。
- 当前版本清单明确标为 `unsigned`。将来启用 Authenticode 时，先完成安装包签名，再固定最终文件哈希。将 `authenticode` 改为经独立核实的签名证书 SHA-256 指纹，两个安装包均须通过 Windows 信任验证且证书匹配。证书更换时重新审核指纹。不得将验证失败的包降级为未签名包。
- 安装验收通过后，正式发布流程单独生成 Tauri 更新签名。已发布版本不替换同名安装包。第三方工具保留各自的许可和签名，见[第三方声明](../THIRD_PARTY_NOTICES.md)。
