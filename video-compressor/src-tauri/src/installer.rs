use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
};
use tauri::Manager;
#[derive(Serialize)]
pub struct Package {
    pub name: String,
    pub path: String,
    pub size: u64,
}
fn version(value: &str) -> Option<[u64; 3]> {
    let parts: Vec<_> = value.split('.').collect();
    if parts.len() != 3 {
        return None;
    }
    let mut result = [0; 3];
    for (i, p) in parts.iter().enumerate() {
        if p.is_empty() || !p.bytes().all(|x| x.is_ascii_digit()) {
            return None;
        }
        result[i] = p.parse().ok()?
    }
    Some(result)
}
fn package_version(name: &str) -> Option<[u64; 3]> {
    let (stem, ext) = name.rsplit_once('.')?;
    if !["dmg", "pkg"].contains(&ext) {
        return None;
    }
    let stem = if let Some((base, copy)) = stem.rsplit_once(" (") {
        if !copy.ends_with(')') || !copy[..copy.len() - 1].bytes().all(|x| x.is_ascii_digit()) {
            return None;
        }
        base
    } else {
        stem
    };
    let stem = stem.strip_suffix("_aarch64")?;
    let value = stem
        .strip_prefix("轻影_")
        .or_else(|| stem.strip_prefix("LightVid_"))
        .or_else(|| stem.strip_prefix('_'))?;
    version(value)
}
fn scan(dir: &Path, current: [u64; 3]) -> Result<Vec<Package>, String> {
    let mut packages = Vec::new();
    let entries = match fs::read_dir(dir) {
        Ok(x) => x,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(packages),
        Err(_) => return Err("无法读取下载文件夹，请在系统设置中允许轻影访问“下载”文件夹".into()),
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|x| x.to_str()) else {
            continue;
        };
        if package_version(name).is_none_or(|v| v > current) {
            continue;
        }
        let Ok(info) = fs::symlink_metadata(&path) else {
            continue;
        };
        if !info.file_type().is_file() {
            continue;
        }
        packages.push(Package {
            name: name.to_string(),
            path: path.to_string_lossy().into(),
            size: info.len(),
        })
    }
    packages.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(packages)
}
#[tauri::command]
pub fn installer_packages(app: tauri::AppHandle) -> Result<Vec<Package>, String> {
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    scan(
        &dir,
        version(&app.package_info().version.to_string()).ok_or("应用版本无效")?,
    )
}
pub(crate) fn trash(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let script="ObjC.import('Foundation'); function run(argv) { var error=Ref(); var result=Ref(); var ok=$.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError($.NSURL.fileURLWithPath(argv[0]),result,error); if (!ok) throw Error(error[0] ? ObjC.unwrap(error[0].localizedDescription) : '无法移到废纸篓'); }";
        let output = super::media_command("/usr/bin/osascript")
            .args(["-l", "JavaScript", "-e", script, "--"])
            .arg(path)
            .output()
            .map_err(|e| e.to_string())?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr)
                .chars()
                .take(300)
                .collect());
        }
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = path;
        Err("请在系统文件管理器中删除安装包".into())
    }
}
#[derive(Serialize)]
pub struct Cleanup {
    pub removed: usize,
    pub errors: Vec<String>,
}
#[tauri::command]
pub async fn installer_trash(app: tauri::AppHandle, paths: Vec<String>) -> Result<Cleanup, String> {
    if paths.len() > 100 {
        return Err("一次最多清理 100 个安装包".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let allowed = installer_packages(app)?;
        let mut result = Cleanup {
            removed: 0,
            errors: vec![],
        };
        let unique: std::collections::HashSet<_> = paths.into_iter().collect();
        let mut selected = Vec::new();
        for path in unique {
            let Some(item) = allowed.iter().find(|p| p.path == path) else {
                return Err("只能清理下载文件夹中当前或旧版本的轻影安装包".into());
            };
            let actual = PathBuf::from(&path);
            let info = fs::symlink_metadata(&actual).map_err(|e| e.to_string())?;
            if !info.file_type().is_file() || info.len() != item.size {
                return Err("文件已经变化，请刷新列表后重试".into());
            }
            selected.push((item, actual));
        }
        for (item, actual) in selected {
            match trash(&actual) {
                Ok(()) => result.removed += 1,
                Err(e) => result.errors.push(format!("{}：{}", item.name, e)),
            }
        }
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_own_packages() {
        for name in [
            "_1.13.0_aarch64.dmg",
            "轻影_1.14.0_aarch64.dmg",
            "LightVid_1.14.0_aarch64.pkg",
            "LightVid_1.14.0_aarch64 (1).pkg",
        ] {
            assert!(package_version(name).is_some(), "{name}")
        }
        for name in [
            "my-video.mp4",
            "Other_1.14.0_aarch64.dmg",
            "LightVid_1.14_aarch64.pkg",
            "LightVid_1.14.0_aarch64.app",
            "LightVid_1.14.0_aarch64.app.tar.gz",
        ] {
            assert!(package_version(name).is_none(), "{name}")
        }
    }
    #[test]
    fn scan_excludes_future_directories_and_symlinks() {
        let root = std::env::temp_dir().join(format!("lightvid-cleanup-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        fs::write(root.join("轻影_1.13.0_aarch64.dmg"), b"installer").unwrap();
        fs::write(root.join("LightVid_9.0.0_aarch64.pkg"), b"future").unwrap();
        fs::write(root.join("my-video.mp4"), b"original").unwrap();
        fs::create_dir_all(root.join("LightVid_1.14.0_aarch64.pkg")).unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(root.join("my-video.mp4"), root.join("_1.12.0_aarch64.dmg"))
            .unwrap();
        let list = scan(&root, [1, 14, 0]).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].name, "轻影_1.13.0_aarch64.dmg");
        assert_eq!(fs::read(root.join("my-video.mp4")).unwrap(), b"original");
        fs::remove_dir_all(root).unwrap();
    }
}
