// Run against an extracted release directory. No installer is ever executed by this test.
use serde_json::Value;
use std::{fs, path::PathBuf};
use tauri_plugin_updater::UpdaterExt;

#[test]
#[ignore = "requires both published Windows installers and the actual update response"]
fn windows_signed_release() {
    let dir = PathBuf::from(std::env::var_os("LIGHTVID_WINDOWS_RELEASE").unwrap());
    let manifest: Value =
        serde_json::from_slice(&fs::read(dir.join("latest-desktop.json")).unwrap()).unwrap();
    let version = manifest["version"].as_str().unwrap();
    let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    let settings = &config["plugins"]["updater"];
    assert_eq!(settings["requireSignedVersion"], true);
    let mut context = tauri::test::mock_context(tauri::test::noop_assets());
    context
        .config_mut()
        .plugins
        .0
        .insert("updater".into(), settings.clone());
    context.package_info_mut().version = "1.30.0".parse().unwrap();
    let app = tauri::test::mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context)
        .unwrap();
    for (target, suffix) in [
        ("windows-x86_64-nsis", "-setup.exe"),
        ("windows-x86_64-msi", ".msi"),
    ] {
        let builder = || app.updater_builder().target(target);
        let updater = builder().build().unwrap();
        let update = updater.restore_update(manifest.clone()).unwrap().unwrap();
        let name = format!("LightVid_{version}_x64{suffix}");
        assert_eq!(
            update.download_url.as_str(),
            format!("https://github.com/evanpanan/qingying/releases/download/v{version}/{name}")
        );
        let mut bytes = fs::read(dir.join(&name)).unwrap();
        update.verify(&bytes).unwrap();
        let mut mismatch = manifest.clone();
        mismatch["version"] = "99.0.0".into();
        assert!(updater
            .restore_update(mismatch)
            .unwrap()
            .unwrap()
            .verify(&bytes)
            .is_err());
        bytes[0] ^= 1;
        assert!(update.verify(&bytes).is_err());
        let mut same = manifest.clone();
        same["version"] = "1.30.0".into();
        assert!(updater.restore_update(same).unwrap().is_none());
        println!("{target}: {name} verified, modified files and incorrect versions rejected");
    }
}
