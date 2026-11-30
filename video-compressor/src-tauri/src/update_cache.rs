//! Completed, signature-verified updates survive restarts. No partial-download resume claim.
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{path::Path, sync::Mutex, time::Duration};
use tauri::{ipc::Channel, AppHandle, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};
use tokio::sync::watch;

#[derive(Default)]
pub struct Transfers(Mutex<Option<watch::Sender<bool>>>);
struct Guard(AppHandle);
impl Drop for Guard {
    fn drop(&mut self) {
        if let Some(state) = self.0.try_state::<Transfers>() {
            if let Ok(mut active) = state.0.lock() { *active = None; }
        }
    }
}
#[derive(Serialize, Clone)]
#[serde(tag = "event", content = "data")]
pub enum Progress {
    Started { #[serde(rename = "contentLength")] content_length: usize },
    Progress { #[serde(rename = "chunkLength")] chunk_length: usize },
    Verifying,
    Finished,
}
#[derive(Serialize, Deserialize)]
struct Saved { manifest: Value, length: usize }
fn restore(app: &AppHandle, manifest: Value) -> Result<Option<Update>, String> {
    let update=app.updater_builder()
        .timeout(Duration::from_secs(6 * 3600))
        .configure_client(|client| client.connect_timeout(Duration::from_secs(15)).read_timeout(Duration::from_secs(45)))
        .build().map_err(|e| e.to_string())?
        .restore_update(manifest).map_err(|e| e.to_string())?;
    if let Some(ref update)=update {
        let url=&update.download_url;
        if url.scheme()!="https" || url.host_str()!=Some("github.com") || !url.username().is_empty() || url.password().is_some() || url.port().is_some_and(|p|p!=443) || !url.path().starts_with("/evanpanan/qingying/releases/download/") {
            return Err("更新下载地址不正确".into());
        }
    }
    Ok(update)
}
fn directory(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    Ok(app.path().app_cache_dir().map_err(|e| e.to_string())?.join("verified-update"))
}
fn cached(dir: &Path, expected: Option<&Value>) -> Result<(Saved, Vec<u8>), String> {
    let metadata = std::fs::read(dir.join("ready.json")).map_err(|e| e.to_string())?;
    if metadata.len() > 1024 * 1024 { return Err("更新记录异常".into()); }
    let saved: Saved = serde_json::from_slice(&metadata).map_err(|e| e.to_string())?;
    if expected.is_some_and(|m| *m != saved.manifest) { return Err("更新版本已变化".into()); }
    let file = dir.join("ready.bin");
    let size = std::fs::metadata(&file).map_err(|e| e.to_string())?.len();
    if size == 0 || size > 1536 * 1024 * 1024 || size != saved.length as u64 { return Err("更新包不完整".into()); }
    Ok((saved, std::fs::read(file).map_err(|e| e.to_string())?))
}
pub(super) fn save(dir: &Path, manifest: Value, bytes: &[u8]) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    // Commit bytes first, metadata last. A crash leaves no apparently valid new cache.
    std::fs::write(dir.join("ready.part"), bytes).map_err(|e| e.to_string())?;
    std::fs::write(dir.join("state.part"), serde_json::to_vec(&Saved { manifest, length: bytes.len() }).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::rename(dir.join("ready.part"), dir.join("ready.bin")).map_err(|e| e.to_string())?;
    std::fs::rename(dir.join("state.part"), dir.join("ready.json")).map_err(|e| e.to_string())
}

pub(super) fn verified(update:&Update,dir:&Path,manifest:&Value)->Result<Vec<u8>,String>{
    let (_,bytes)=cached(dir,Some(manifest))?;
    update.verify(&bytes).map_err(|e|e.to_string())?;
    Ok(bytes)
}
#[tauri::command]
pub async fn update_cached(app: AppHandle) -> Result<Option<Value>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = directory(&app)?;
        let Ok((saved, bytes)) = cached(&dir, None) else { return Ok(None) };
        let Some(update) = restore(&app, saved.manifest.clone())? else {
            let _ = std::fs::remove_file(dir.join("ready.json"));
            let _ = std::fs::remove_file(dir.join("ready.bin"));
            return Ok(None);
        };
        if update.verify(&bytes).is_err() { return Ok(None); }
        Ok(Some(saved.manifest))
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn update_fetch(app: AppHandle, manifest: Value, on_event: Channel<Progress>) -> Result<(), String> {
    if super::update_location::update_location()?.blocked { return Err("请先完成应用安装".into()); }
    let (sender, mut cancel) = watch::channel(false);
    {
        let state = app.state::<Transfers>();
        let mut active = state.0.lock().map_err(|_| "更新状态异常")?;
        if active.is_some() { return Err("已有更新正在下载".into()); }
        *active = Some(sender);
    }
    let _guard = Guard(app.clone());
    let dir = directory(&app)?;
    let update = restore(&app, manifest.clone())?.ok_or("该更新不比当前版本新")?;
    // Reuse only the exact manifest and re-verify with the configured public key.
    if let Ok(bytes) = verified(&update,&dir,&manifest) {
        {
            let _ = on_event.send(Progress::Started { content_length: bytes.len() });
            let _ = on_event.send(Progress::Progress { chunk_length: bytes.len() });
            let _ = on_event.send(Progress::Finished);
            return Ok(());
        }
    }
    let mut started = false;
    let transfer = update.download(|size, total| {
        if !started { started = true; let _ = on_event.send(Progress::Started { content_length: total.unwrap_or(0) as usize }); }
        let _ = on_event.send(Progress::Progress { chunk_length: size });
    }, || {let _=on_event.send(Progress::Verifying);});
    let bytes = tokio::select! {
        result = transfer => result.map_err(|e| e.to_string())?,
        _ = cancel.changed() => return Err("更新下载已停止".into()),
    };
    // The official updater verifies signatures and signed versions before returning bytes.
    update.verify(&bytes).map_err(|e| e.to_string())?;
    tauri::async_runtime::spawn_blocking(move || save(&dir, manifest, &bytes)).await.map_err(|e| e.to_string())??;
    let _ = on_event.send(Progress::Finished);
    Ok(())
}
#[tauri::command]
pub fn update_fetch_cancel(app: AppHandle) -> Result<(), String> {
    if let Some(sender) = app.state::<Transfers>().0.lock().map_err(|_| "更新状态异常")?.as_ref() { let _ = sender.send(true); }
    Ok(())
}
#[tauri::command]
pub async fn update_install_cached(app: AppHandle, manifest: Value) -> Result<(), String> {
    if super::update_location::update_location()?.blocked { return Err("请先完成应用安装".into()); }
    {
        let state=app.state::<Transfers>();
        let mut active=state.0.lock().map_err(|_| "更新状态异常")?;
        if active.is_some(){return Err("请等待更新下载完成".into())}
        let (sender,_)=watch::channel(false);*active=Some(sender);
    }
    let _guard=Guard(app.clone());
    tauri::async_runtime::spawn_blocking(move || {
        let update = restore(&app, manifest.clone())?.ok_or("该更新不比当前版本新")?;
        let bytes=verified(&update,&directory(&app)?,&manifest).map_err(|e|format!("更新缓存不可用：{e}"))?;
        update.install(bytes).map_err(|e| e.to_string())
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn completed_cache_rejects_different_manifest_and_truncated_bytes() {
        let dir = std::env::temp_dir().join(format!("lightvid-cache-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let m = serde_json::json!({"version":"1.28.0"});
        save(&dir, m.clone(), b"verified fixture").unwrap();
        assert_eq!(cached(&dir, Some(&m)).unwrap().1, b"verified fixture");
        assert!(cached(&dir, Some(&serde_json::json!({"version":"1.29.0"}))).is_err());
        std::fs::write(dir.join("ready.bin"), b"partial").unwrap();
        assert!(cached(&dir, Some(&m)).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn completed_update_is_verified_again_before_reuse(){
        let config:Value=serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let mut context=tauri::test::mock_context(tauri::test::noop_assets());
        context.config_mut().plugins.0.insert("updater".into(),config["plugins"]["updater"].clone());
        let app=tauri::test::mock_builder().plugin(tauri_plugin_updater::Builder::new().build()).build(context).unwrap();
        let updater=app.updater_builder().target("darwin-aarch64").build().unwrap();
        let manifest=serde_json::json!({"version":"1.7.0","platforms":{"darwin-aarch64":{"url":"https://github.com/evanpanan/qingying/releases/download/v1.7.0/fixture.tar.gz","signature":include_str!("../../tests/fixtures/update-test.app.tar.gz.sig").trim()}}});
        let update=updater.restore_update(manifest.clone()).unwrap().unwrap();
        let dir=std::env::temp_dir().join(format!("lightvid-cache-signed-{}",std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let bytes=include_bytes!("../../tests/fixtures/update-test.app.tar.gz");
        save(&dir,manifest.clone(),bytes).unwrap();
        assert_eq!(verified(&update,&dir,&manifest).unwrap(),bytes);
        let mut bad=bytes.to_vec();bad[10]^=1;
        std::fs::write(dir.join("ready.bin"),bad).unwrap();
        assert!(verified(&update,&dir,&manifest).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }

}
