export const featureNames={auto_clip:'智能切片',parse_link:'解析视频链接',download_video:'下载视频',download_audio:'下载音频',download_image:'下载图片',transcribe_link:'链接提取文案',transcribe_local:'本地视频提取文案',repair:'去字幕或水印',enhance:'高清增强',subtitles:'生成英文字幕',dubbing:'生成英文配音',subtitles_dubbing:'英文字幕和配音',subtitle_track:'移除字幕轨',convert:'格式转换',compress:'视频压缩',repair_preview:'修复预览或试修'} as const
export type Feature=keyof typeof featureNames
export type Outcome='success'|'failed'|'cancelled'
export type UsageEvent={event:'功能开始'|'功能完成';feature:Feature;outcome?:Outcome;duration_ms?:number}
export function createUsageRecorder(send:(event:UsageEvent)=>void,now=()=>performance.now()){
 return (feature:Feature)=>{const start=now();send({event:'功能开始',feature});let ended=false;return (outcome:Outcome)=>{if(ended)return;ended=true;send({event:'功能完成',feature,outcome,duration_ms:Math.max(0,Math.min(86400000,Math.round((now()-start)/100)*100))})}}
}
