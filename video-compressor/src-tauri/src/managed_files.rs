//! Explicit output inventory. Source videos are never registered by processing commands.
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, VecDeque},
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
static REGISTRY: Mutex<()> = Mutex::new(());
struct Snapshots {
    files: BTreeMap<String, Approved>,
    generations: VecDeque<Vec<String>>,
}
static SNAPSHOT: Mutex<Snapshots> = Mutex::new(Snapshots {
    files: BTreeMap::new(),
    generations: VecDeque::new(),
});
#[derive(Clone, Serialize, Deserialize)]
struct Entry {
    path: String,
    kind: String,
    #[serde(default)]
    stamp: Option<Fingerprint>,
}
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
struct Fingerprint {
    bytes: u64,
    modified: u128,
    device: u64,
    inode: u64,
}
#[derive(Clone)]
struct Approved {
    path: PathBuf,
    stamp: Fingerprint,
}
#[derive(Serialize)]
pub struct Item {
    id: String,
    name: String,
    path: String,
    kind: String,
    size: u64,
    modified: u64,
}
#[derive(Serialize)]
pub struct Inventory {
    items: Vec<Item>,
    warnings: Vec<String>,
}
#[derive(Serialize)]
pub struct Removed {
    removed: Vec<String>,
    errors: Vec<String>,
}
fn media(path: &Path) -> bool {
    path.extension().and_then(|x| x.to_str()).is_some_and(|x| {
        [
            "mp4", "mov", "mkv", "webm", "avi", "m4v", "wmv", "flv", "3gp", "mpg", "mpeg", "ts",
            "m2ts", "vob", "ogv", "mp3", "m4a", "aac", "wav", "ogg", "flac",
        ]
        .contains(&x.to_ascii_lowercase().as_str())
    })
}
fn fingerprint(path: &Path) -> Result<Fingerprint, String> {
    let m = fs::symlink_metadata(path).map_err(|_| "文件已移动或删除")?;
    if !m.is_file() || m.file_type().is_symlink() {
        return Err("不清理文件夹或符号链接".into());
    }
    let modified = m
        .modified()
        .map_err(|e| e.to_string())?
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    #[cfg(unix)]
    let (device, inode) = {
        use std::os::unix::fs::MetadataExt;
        (m.dev(), m.ino())
    };
    #[cfg(not(unix))]
    let (device, inode) = (0, 0);
    Ok(Fingerprint {
        bytes: m.len(),
        modified,
        device,
        inode,
    })
}
fn registry(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("managed-files.json"))
}
fn read(path: &Path) -> Result<Vec<Entry>, String> {
    match fs::read(path) {
        Ok(bytes) => {
            serde_json::from_slice(&bytes).map_err(|_| "文件记录损坏，请保留记录并联系支持".into())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(vec![]),
        Err(e) => Err(e.to_string()),
    }
}
fn add(path: &Path, file: &Path, kind: &str) -> Result<(), String> {
    if !media(file) {
        return Ok(());
    }
    fingerprint(file)?;
    let canonical = file.canonicalize().map_err(|e| e.to_string())?;
    let value = canonical.to_string_lossy().to_string();
    let mut entries = read(path)?;
    entries.retain(|e| e.path != value);
    {
        entries.push(Entry {
            path: value,
            kind: kind.into(),
            stamp: Some(fingerprint(&canonical)?),
        });
        let temp = path.with_extension("tmp");
        fs::write(
            &temp,
            serde_json::to_vec(&entries).map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())?;
        fs::rename(temp, path).map_err(|e| e.to_string())?
    }
    Ok(())
}
pub fn remember(app: &tauri::AppHandle, file: &Path, kind: &str) -> Result<(), String> {
    let _lock = REGISTRY.lock().map_err(|_| "文件记录不可用")?;
    add(&registry(app)?, file, kind)
}
fn collect(dir: &Path, depth: usize, out: &mut Vec<Entry>) {
    if depth > 3
        || fs::symlink_metadata(dir)
            .map(|m| m.file_type().is_symlink() || !m.is_dir())
            .unwrap_or(true)
    {
        return;
    }
    let Ok(rows) = fs::read_dir(dir) else { return };
    for row in rows.flatten() {
        let p = row.path();
        let Ok(m) = fs::symlink_metadata(&p) else {
            continue;
        };
        if m.file_type().is_symlink() {
            continue;
        }
        if m.is_dir() {
            collect(&p, depth + 1, out)
        } else if media(&p) {
            out.push(Entry {
                path: p.to_string_lossy().into(),
                kind: "download".into(),
                stamp: None,
            })
        }
    }
}
fn approve(
    entries: Vec<Entry>,
    packages: Vec<super::installer::Package>,
) -> (Vec<Item>, BTreeMap<String, Approved>) {
    let mut unique = BTreeMap::new();
    for e in entries {
        let original = Path::new(&e.path);
        if media(original) && fingerprint(original).is_ok() {
            if let Ok(canonical) = original.canonicalize() {
                unique
                    .entry(canonical.to_string_lossy().to_string())
                    .or_insert((e.kind, e.stamp));
            }
        }
    }
    for p in packages {
        let original = Path::new(&p.path);
        if fingerprint(original).is_ok() {
            if let Ok(canonical) = original.canonicalize() {
                unique.insert(
                    canonical.to_string_lossy().to_string(),
                    ("installer".into(), None),
                );
            }
        }
    }
    let mut approved = BTreeMap::new();
    let mut items = vec![];
    let epoch = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let mut seen = std::collections::HashSet::new();
    for (path, (kind, stored)) in unique {
        let p = PathBuf::from(path);
        let Ok(stamp) = fingerprint(&p) else { continue };
        if stored.as_ref().is_some_and(|s| s != &stamp) {
            continue;
        }
        let Ok(p) = p.canonicalize() else { continue };
        if !seen.insert(p.clone()) {
            continue;
        }
        let id = format!("{epoch}-{}", items.len());
        items.push(Item {
            id: id.clone(),
            name: p.file_name().unwrap_or_default().to_string_lossy().into(),
            path: p.to_string_lossy().into(),
            kind,
            size: stamp.bytes,
            modified: (stamp.modified / 1_000_000_000) as u64,
        });
        approved.insert(id, Approved { path: p, stamp });
    }
    items.sort_by(|a, b| b.modified.cmp(&a.modified).then(a.path.cmp(&b.path)));
    (items, approved)
}
#[tauri::command]
pub async fn managed_files(app: tauri::AppHandle) -> Result<Inventory, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut warnings = vec![];
        let mut entries = {
            let _lock = REGISTRY.lock().map_err(|_| "文件记录不可用")?;
            read(&registry(&app)?)?
        };
        if let Ok(dir) = app.path().download_dir() {
            collect(&dir.join("轻影"), 0, &mut entries)
        }
        for r in super::library::library_list(app.clone())? {
            entries.push(Entry {
                path: r.path,
                kind: "processed".into(),
                stamp: None,
            });
            if let Some(path) = r.saved_path {
                entries.push(Entry {
                    path,
                    kind: "export".into(),
                    stamp: None,
                })
            }
        }
        let packages = super::installer::installer_packages(app).unwrap_or_else(|e| {
            warnings.push(e);
            vec![]
        });
        let (items, approved) = approve(entries, packages);
        let mut snapshots = SNAPSHOT.lock().map_err(|_| "文件列表不可用")?;
        snapshots
            .generations
            .push_back(approved.keys().cloned().collect());
        snapshots.files.extend(approved);
        while snapshots.generations.len() > 4 {
            if let Some(ids) = snapshots.generations.pop_front() {
                for id in ids {
                    snapshots.files.remove(&id);
                }
            }
        }
        Ok(Inventory { items, warnings })
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn managed_import(app: tauri::AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let files = app
            .dialog()
            .file()
            .add_filter(
                "Video & audio",
                &[
                    "mp4", "mov", "mkv", "webm", "avi", "m4v", "mp3", "m4a", "wav", "aac", "flac",
                    "ogg",
                ],
            )
            .blocking_pick_files();
        if let Some(files) = files {
            for file in files {
                let path = file.into_path().map_err(|e| e.to_string())?;
                remember(&app, &path, "imported")?
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub fn managed_reveal(id: String) -> Result<(), String> {
    let snapshot = SNAPSHOT.lock().map_err(|_| "文件列表不可用")?;
    let item = snapshot.files.get(&id).ok_or("请刷新文件列表")?;
    if fingerprint(&item.path)? != item.stamp {
        return Err("文件已经变化，请刷新列表后重试".into());
    }
    #[cfg(target_os = "macos")]
    super::media_command("open")
        .arg("-R")
        .arg(&item.path)
        .status()
        .map_err(|e| e.to_string())?;
    Ok(())
}
fn remove_selected(
    snapshot: &mut BTreeMap<String, Approved>,
    ids: Vec<String>,
    mut trash: impl FnMut(&Path) -> Result<(), String>,
) -> Result<Removed, String> {
    if ids.is_empty() || ids.len() > 100 {
        return Err("一次请选择 1–100 个文件".into());
    }
    let ids: std::collections::BTreeSet<_> = ids.into_iter().collect();
    let mut selected = vec![];
    for id in ids {
        let item = snapshot.get(&id).ok_or("请刷新文件列表")?;
        if fingerprint(&item.path)? != item.stamp {
            return Err("文件已经变化，请刷新列表后重试".into());
        }
        selected.push((id, item.clone()));
    }
    let mut result = Removed {
        removed: vec![],
        errors: vec![],
    };
    for (id, item) in selected {
        if fingerprint(&item.path).ok().as_ref() != Some(&item.stamp) {
            result.errors.push("文件已经变化，请刷新列表后重试".into());
            continue;
        }
        match trash(&item.path) {
            Ok(()) => {
                snapshot.remove(&id);
                result.removed.push(id)
            }
            Err(e) => result.errors.push(format!(
                "{}：{e}",
                item.path.file_name().unwrap_or_default().to_string_lossy()
            )),
        }
    }
    Ok(result)
}
#[tauri::command]
pub async fn managed_trash(app: tauri::AppHandle, ids: Vec<String>) -> Result<Removed, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let jobs = app.state::<super::repair::Jobs>();
        let jobs = jobs.0.lock().map_err(|_| "任务状态异常")?;
        if !jobs.is_empty() {
            return Err("请等待正在处理的任务结束".into());
        }
        let mut snapshot = SNAPSHOT.lock().map_err(|_| "文件列表不可用")?;
        remove_selected(&mut snapshot.files, ids, super::installer::trash)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn inventory_excludes_sources_and_links_and_detects_replacement() {
        let root = std::env::temp_dir().join(format!("lightvid-managed-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let source = root.join("original.mp4");
        let output = root.join("result.mp4");
        fs::write(&source, b"keep").unwrap();
        fs::write(&output, b"result").unwrap();
        let registry = root.join("files.json");
        add(&registry, &output, "processed").unwrap();
        add(&registry, &output, "processed").unwrap();
        assert_eq!(read(&registry).unwrap().len(), 1);
        let (items, approved) = approve(read(&registry).unwrap(), vec![]);
        assert_eq!(items.len(), 1);
        assert_ne!(items[0].path, source.to_string_lossy());
        let stamp = approved.values().next().unwrap().stamp.clone();
        fs::remove_file(&output).unwrap();
        fs::write(&output, b"new-result").unwrap();
        assert_ne!(fingerprint(&output).unwrap(), stamp);
        let mut legacy = read(&registry).unwrap();
        legacy.push(Entry {
            path: output.to_string_lossy().into(),
            kind: "processed".into(),
            stamp: None,
        });
        assert!(approve(legacy, vec![]).0.is_empty());
        #[cfg(unix)]
        {
            let link = root.join("link.mp4");
            std::os::unix::fs::symlink(&source, &link).unwrap();
            assert!(add(&registry, &link, "processed").is_err());
        }
        assert_eq!(fs::read(&source).unwrap(), b"keep");
        fs::remove_dir_all(root).unwrap();
    }
}

#[cfg(test)]
mod deletion_tests {
    use super::*;
    #[test]
    fn validates_entire_selection_and_preserves_failed_files() {
        let dir = std::env::temp_dir().join(format!("lightvid-delete-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let a = dir.join("a.mp4");
        let b = dir.join("b.mp4");
        fs::write(&a, b"a").unwrap();
        fs::write(&b, b"b").unwrap();
        let (items, mut approved) = approve(
            vec![
                Entry {
                    path: a.to_string_lossy().into(),
                    kind: "processed".into(),
                    stamp: None,
                },
                Entry {
                    path: b.to_string_lossy().into(),
                    kind: "download".into(),
                    stamp: None,
                },
            ],
            vec![],
        );
        let mut calls = 0;
        assert!(remove_selected(
            &mut approved,
            vec![items[0].id.clone(), "unapproved".into()],
            |_| {
                calls += 1;
                Ok(())
            }
        )
        .is_err());
        assert_eq!(calls, 0);
        assert!(
            remove_selected(&mut approved, vec![items[0].id.clone(); 101], |_| panic!(
                "oversized batch must not run"
            ))
            .is_err()
        );
        assert!(remove_selected(&mut approved, vec![], |_| panic!(
            "empty batch must not run"
        ))
        .is_err());
        let canonical_a = a.canonicalize().unwrap();
        let result = remove_selected(
            &mut approved,
            items.iter().map(|i| i.id.clone()).collect(),
            |p| {
                if p == canonical_a {
                    fs::remove_file(p).map_err(|e| e.to_string())
                } else {
                    Err("permission denied".into())
                }
            },
        )
        .unwrap();
        assert_eq!(result.removed.len(), 1);
        assert_eq!(result.errors.len(), 1);
        assert!(b.exists());
        assert_eq!(approved.len(), 1);
        fs::write(&b, b"changed personal content").unwrap();
        let ids = approved.keys().cloned().collect::<Vec<_>>();
        assert!(remove_selected(&mut approved, ids, |_| panic!(
            "must not delete replacement"
        ))
        .is_err());
        fs::remove_dir_all(dir).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn never_scans_a_linked_download_directory() {
        let dir = std::env::temp_dir().join(format!("lightvid-scan-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("personal.mp4"), b"personal").unwrap();
        let link = dir.with_extension("link");
        std::os::unix::fs::symlink(&dir, &link).unwrap();
        let mut entries = vec![];
        collect(&link, 0, &mut entries);
        assert!(entries.is_empty());
        fs::remove_file(link).unwrap();
        fs::remove_dir_all(dir).unwrap();
    }
}
