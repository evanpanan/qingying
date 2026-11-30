// Refresh only our application registration; never reset or restart the user's Dock.
#[cfg(target_os = "macos")]
pub fn refresh(app: tauri::AppHandle) {
    use tauri::Manager;
    let Ok(exe) = std::env::current_exe() else { return };
    let Some(bundle) = app_bundle(&exe) else { return };
    if !bundle.join("Contents/Resources/lightvid-mark.icns").is_file() { return }
    let Ok(cache) = app.path().app_cache_dir() else { return };
    let marker = cache.join("registered-flat-brand-v2");
    if std::fs::read_to_string(&marker).ok().as_deref() == Some(bundle.to_string_lossy().as_ref()) { return }
    let status = super::media_command("/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister")
        .arg("-f").arg(&bundle).stdout(std::process::Stdio::null()).stderr(std::process::Stdio::null()).status();
    if status.is_ok_and(|s| s.success()) {
        let _ = std::fs::create_dir_all(&cache);
        let _ = std::fs::write(marker, bundle.to_string_lossy().as_bytes());
    }
}
#[cfg(not(target_os = "macos"))]
pub fn refresh(_: tauri::AppHandle) {}
#[cfg(any(target_os = "macos", test))]
fn app_bundle(exe: &std::path::Path) -> Option<std::path::PathBuf> {
    let macos = exe.parent()?;
    let contents = macos.parent()?;
    let bundle = contents.parent()?;
    (macos.file_name()? == "MacOS" && contents.file_name()? == "Contents" && bundle.extension()? == "app").then(|| bundle.to_path_buf())
}
#[cfg(test)]
mod tests {
    use super::app_bundle;
    use std::path::Path;
    #[test] fn accepts_only_a_current_application_bundle() {
        assert_eq!(app_bundle(Path::new("/Applications/轻影.app/Contents/MacOS/lightvid")), Some("/Applications/轻影.app".into()));
        assert!(app_bundle(Path::new("/tmp/target/debug/lightvid")).is_none());
        assert!(app_bundle(Path::new("/Applications/Other.app/bin/lightvid")).is_none());
    }
}
