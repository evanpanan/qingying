use serde::Serialize;
#[derive(Clone,Serialize,Debug)]
pub struct DownloadProgress {
 pub task_id:String,pub progress:Option<f64>,pub received:u64,pub total:Option<u64>,pub speed:Option<f64>,pub stage:String,
}
impl DownloadProgress {
 pub fn stage(task:&str,stage:&str)->Self {Self{task_id:task.into(),progress:None,received:0,total:None,speed:None,stage:stage.into()}}
 pub fn parse(task:&str,line:&str)->Option<Self>{
  let raw=line.strip_prefix("LIGHTVID_TRANSFER:")?;
  let v:serde_json::Value=serde_json::from_str(raw).ok()?;
  let received=v.get("downloaded_bytes").or_else(||v.get("received")).and_then(|v|v.as_u64()).unwrap_or(0);
  // Estimated totals are not labelled as exact file sizes.
  let total=v.get("total_bytes").or_else(||v.get("total")).and_then(|v|v.as_u64()).filter(|n|*n>0&&*n>=received);
  let speed=v.get("speed").and_then(|v|v.as_f64()).filter(|v|v.is_finite()&&*v>=0.0);
  Some(Self{task_id:task.into(),progress:total.map(|n|(received as f64/n as f64*100.0).min(99.0)),received,total,speed,stage:if v.get("status").and_then(|v|v.as_str())==Some("finished"){"processing"}else{"download"}.into()})
 }
}
#[cfg(test)]mod tests {use super::*;#[test]fn measured_bytes_and_unknown_totals(){let p=DownloadProgress::parse("id",r#"LIGHTVID_TRANSFER:{"downloaded_bytes":123,"total_bytes":1000,"speed":52}"#).unwrap();assert_eq!(p.progress,Some(12.3));assert_eq!(p.speed,Some(52.0));let p=DownloadProgress::parse("id",r#"LIGHTVID_TRANSFER:{"downloaded_bytes":123,"total_bytes_estimate":1000}"#).unwrap();assert_eq!(p.total,None);assert_eq!(p.progress,None);assert!(DownloadProgress::parse("id","LIGHTVID_TRANSFER:bad").is_none())}}
