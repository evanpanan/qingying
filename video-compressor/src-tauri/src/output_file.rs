use std::{fs::{OpenOptions},io,path::{Path,PathBuf}};
pub fn reserve(requested:&Path)->io::Result<PathBuf>{
 let stem=requested.file_stem().unwrap_or_default().to_string_lossy();let ext=requested.extension().map(|e|format!(".{}",e.to_string_lossy())).unwrap_or_default();
 for n in 0..10000 {let path=if n==0 {requested.to_path_buf()}else{requested.with_file_name(format!("{stem}_{n}{ext}"))};match OpenOptions::new().write(true).create_new(true).open(&path){Ok(_)=>return Ok(path),Err(e) if e.kind()==io::ErrorKind::AlreadyExists=>continue,Err(e)=>return Err(e)}}
 Err(io::Error::new(io::ErrorKind::AlreadyExists,"文件名过多，请换一个输出目录"))
}
pub struct Pending(pub PathBuf,pub bool);
impl Drop for Pending{fn drop(&mut self){if !self.1{let _=std::fs::remove_file(&self.0);}}}
#[cfg(test)] mod tests{use super::*;#[test]fn never_overwrites_previous_or_concurrent_results(){let dir=std::env::temp_dir().join(format!("lightvid-output-{}",std::process::id()));std::fs::create_dir_all(&dir).unwrap();let p=dir.join("视频.mp4");std::fs::write(&p,b"keep previous result").unwrap();let a=reserve(&p).unwrap();let b=reserve(&p).unwrap();assert_ne!(a,b);assert_eq!(std::fs::read(&p).unwrap(),b"keep previous result");assert_eq!(a.file_name().unwrap(),"视频_1.mp4");std::fs::remove_dir_all(dir).unwrap();}}
