use serde::Serialize;
use std::{
    io::{BufRead, BufReader, Read},
    process::Stdio,
};
use tauri::{Emitter, Manager};
#[derive(Serialize)]
pub struct Prepared {
    pub title: String,
    pub duration: f64,
}
#[tauri::command]
pub async fn transcript_link_prepare(
    app: tauri::AppHandle,
    job: String,
    url: String,
) -> Result<Prepared, String> {
    super::validate_share_url(&url)?;
    tauri::async_runtime::spawn_blocking(move||{
  let dir=super::repair::job_dir(&app,&job)?;let source=dir.join("source");if source.exists(){return Err("请重新开始提取".into())}
  let engine=super::downloader_path(&app)?;let runtime=super::javascript_runtime(&engine)?;let ffmpeg=super::resolve_ffmpeg_path(&app)?;
  let mut command=super::media_command(engine);
  command.args(["--ignore-config","--js-runtimes",&runtime,"--no-playlist","--playlist-items","1","--no-warnings","--no-simulate","--newline","--socket-timeout","15","--retries","1","--extractor-retries","1","-f","ba/w[acodec!=none]/b","--ffmpeg-location"]).arg(&ffmpeg).args(["--progress-template","download:LIGHTVID_PROGRESS:%(progress._percent_str)s","--print","before_dl:LIGHTVID_TITLE:%(title)j","-o"]).arg(&source).args(["--",&url]).stdout(Stdio::piped()).stderr(Stdio::piped());
  #[cfg(unix)]{use std::os::unix::process::CommandExt;command.process_group(0);}
  let state=app.state::<super::repair::Jobs>();let mut running=state.0.lock().map_err(|_|"任务状态异常")?;if running.contains_key(&job){return Err("当前链接正在处理中".into())}let mut child=command.spawn().map_err(|e|format!("无法读取链接：{e}"))?;running.insert(job.clone(),child.id());drop(running);
  let _=app.emit("repair-progress",serde_json::json!({"job":job,"progress":3,"text":"正在读取视频语音…"}));
  let stderr=child.stderr.take().ok_or("无法读取引擎状态")?;let errors=std::thread::spawn(move||{let mut reader=BufReader::new(stderr);let mut tail=Vec::new();let mut block=[0u8;4096];while let Ok(n)=reader.read(&mut block){if n==0{break}tail.extend_from_slice(&block[..n]);if tail.len()>8192{tail.drain(..tail.len()-8192);}}String::from_utf8_lossy(&tail).into_owned()});
  let mut title="视频文案".to_string();if let Some(stdout)=child.stdout.take(){for line in BufReader::new(stdout).lines().map_while(Result::ok){if let Some(value)=line.strip_prefix("LIGHTVID_TITLE:"){if let Ok(value)=serde_json::from_str::<String>(value){title=value}}if let Some(value)=line.strip_prefix("LIGHTVID_PROGRESS:"){if let Ok(n)=value.trim().trim_end_matches('%').parse::<f64>(){let _=app.emit("repair-progress",serde_json::json!({"job":job,"progress":5+(n.clamp(0.,100.)*0.25) as u8,"text":"正在读取视频语音…"}));}}}}
  let status=child.wait().map_err(|e|e.to_string());let _=state.0.lock().map(|mut map|map.remove(&job));let error=errors.join().unwrap_or_default();if !status?.success(){return Err(if error.is_empty(){"读取视频失败或已停止，请确认作品公开可访问".into()}else{error.chars().take(600).collect()})}
  let duration=super::probe_duration(&ffmpeg,&source.to_string_lossy()).filter(|n|n.is_finite()&&*n>0.).ok_or("未读取到有效语音，请确认作品包含音轨")?;
  Ok(Prepared{title,duration})
 }).await.map_err(|e|e.to_string())?
}
