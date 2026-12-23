use super::repair::{job_dir, run_worker};
use serde_json::{json, Value};
use std::{
    fs,
    sync::{Mutex, MutexGuard},
};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

static ACTIVE: Mutex<()> = Mutex::new(());
pub fn lock() -> Result<MutexGuard<'static, ()>, String> {
    ACTIVE
        .try_lock()
        .map_err(|_| "音色任务进行中，请稍后重试".into())
}
fn saved(id: &str) -> bool {
    id.strip_prefix("saved-")
        .is_some_and(|v| v.len() == 36 && v.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-'))
}
pub fn custom(id: &str) -> bool {
    cfg!(all(target_os = "macos", target_arch = "aarch64"))
        && (matches!(id, "original" | "warm" | "deep" | "documentary") || saved(id))
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    action: String,
    #[serde(default)]
    voice: String,
    #[serde(default)]
    text: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    remember: bool,
    #[serde(default)]
    voice_consent: bool,
    input: Option<String>,
}

#[tauri::command]
pub async fn voice_request(
    app: tauri::AppHandle,
    job: String,
    request: Request,
) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !custom("warm") {
            return Err("仅支持 Apple Silicon Mac".into());
        }
        if request.action == "status" {
            let version = std::process::Command::new("/usr/bin/sw_vers")
                .arg("-productVersion")
                .output()
                .map_err(|e| e.to_string())?;
            if String::from_utf8_lossy(&version.stdout)
                .split('.')
                .next()
                .and_then(|s| s.parse::<u32>().ok())
                .unwrap_or(0)
                < 14
            {
                return Err("需要 macOS 14 或更新版本".into());
            }
        }
        let dir = job_dir(&app, &job)?;
        let output = dir.join("voice.wav");
        let id = request.voice.as_str();
        let mut data = json!({"action":request.action,"voice":id,"output":output});
        let _guard = if request.action == "status" {
            None
        } else {
            Some(lock()?)
        };
        match request.action.as_str() {
            "generate"
                if custom(id)
                    && !request.text.trim().is_empty()
                    && request.text.encode_utf16().count() <= 300 =>
            {
                if id == "original" {
                    if !request.voice_consent {
                        return Err("请确认音色使用授权".into());
                    }
                    let source = fs::canonicalize(request.input.ok_or("请先选择文件")?)
                        .map_err(|_| "文件已移动或不存在")?;
                    if !app.asset_protocol_scope().is_allowed(&source) || !source.is_file() {
                        return Err("请重新选择文件".into());
                    }
                    data["input"] = json!(source);
                    data["voiceConsent"] = json!(true);
                }
                data["text"] = json!(request.text);
                data["label"] = json!(request.label);
                data["remember"] = json!(request.remember);
            }
            "status" => {}
            "remove" if matches!(id, "clone" | "design") => {}
            "forget" if saved(id) => {}
            _ => return Err("无效的音色操作".into()),
        }
        let result = run_worker(&app, &job, &dir, "voice.mjs", data);
        for name in ["spec.json", "sample.wav", "voice.json", "speech-native.raw"] {
            let _ = fs::remove_file(dir.join(name));
        }
        let mut result = result?;
        if request.action == "generate" {
            if !output.is_file() {
                return Err("语音生成失败，请重试".into());
            }
            app.asset_protocol_scope()
                .allow_file(&output)
                .map_err(|e| e.to_string())?;
            result["path"] = json!(output);
        }
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn voice_save(app: tauri::AppHandle, job: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let source = job_dir(&app, &job)?.join("voice.wav");
        if !source.is_file() {
            return Err("未找到处理结果".to_string());
        }
        if let Some(target) = app
            .dialog()
            .file()
            .set_file_name("LightVid.wav")
            .add_filter("WAV", &["wav"])
            .blocking_save_file()
        {
            let path = target.into_path().map_err(|e| e.to_string())?;
            if !path
                .extension()
                .is_some_and(|e| e.eq_ignore_ascii_case("wav"))
                || path == source
            {
                return Err("请选择 WAV 保存路径".into());
            }
            fs::copy(source, &path).map_err(|e| e.to_string())?;
            let _ = super::managed_files::remember(&app, &path, "export");
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[test]
fn reject_paths_as_voice_names() {
    assert!(saved("saved-12345678-90ab-cdef-1234-567890123456"));
    for v in [
        "saved-../clone",
        "saved-",
        "/tmp",
        "__proto__",
        "saved-../../../../../../../../../../../../",
    ] {
        assert!(!saved(v));
        assert!(!custom(v))
    }
}
