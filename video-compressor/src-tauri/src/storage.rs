use serde::Serialize;
use std::{fs,path::Path};
use tauri::Manager;
#[derive(Serialize)]pub struct Usage{models:u64,temporary:u64,results:u64}
fn bytes(path:&Path)->u64{let Ok(meta)=fs::symlink_metadata(path)else{return 0};if meta.file_type().is_symlink(){return 0}if meta.is_file(){return meta.len()}fs::read_dir(path).map(|rows|rows.flatten().map(|r|bytes(&r.path())).sum()).unwrap_or(0)}
#[tauri::command]pub fn storage_usage(app:tauri::AppHandle)->Result<Usage,String>{let cache=app.path().app_cache_dir().map_err(|e|e.to_string())?;let data=app.path().app_data_dir().map_err(|e|e.to_string())?;Ok(Usage{models:bytes(&cache.join("speech-models")),temporary:bytes(&cache.join("repair")),results:bytes(&data.join("results"))})}
#[tauri::command]pub fn storage_clear_models(app:tauri::AppHandle)->Result<(),String>{if !app.state::<super::repair::Jobs>().0.lock().map_err(|_|"任务状态异常")?.is_empty(){return Err("请等待正在处理的任务结束".into())}let path=app.path().app_cache_dir().map_err(|e|e.to_string())?.join("speech-models");if path.exists(){let metadata=fs::symlink_metadata(&path).map_err(|e|e.to_string())?;if metadata.file_type().is_symlink(){return Err("模型目录异常，未作清理".into())}fs::remove_dir_all(path).map_err(|e|e.to_string())?}Ok(())}
