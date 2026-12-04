import { transcriptMedia } from './transcript-source'
import { nativeAudioSamples } from './audio-samples'
import { cloudTranscript } from './cloud-transcript'
import { existingTranscript } from './transcript-subtitles'
import {transcriptReporter} from './transcript-policy'
import {measureFeature} from './product-analytics'
import {invoke} from '@tauri-apps/api/core'
import {listen} from '@tauri-apps/api/event'
import {downloadMedia} from './download'
import {shareUrl,type DownloadData} from './media'
import {isTauri} from './env'
import {type SpeechRow} from '../../desktop-ai/translation-core.mjs'
export interface TranscriptResult {rows:SpeechRow[];text:string;srt:string;timing?:'none'}
export interface TranscriptSource {url:string;title:string;mediaUrl?:string}
let source:TranscriptSource|null=null
export function offerTranscript(value:TranscriptSource){source=value;window.dispatchEvent(new Event('lightvid:transcribe'));if(!isTauri())window.location.hash='transcribe'}
export function takeTranscript(){const value=source;source=null;return value}
export async function transcribeVideo(file:File,duration:number|undefined,signal:AbortSignal,progress:(n:number,text:string,rows?:SpeechRow[],draftText?:string)=>void,_language='chinese'):Promise<TranscriptResult>{
 progress=transcriptReporter(progress)
 if(file.size>200*1024*1024)throw Error('网页版支持 200 MB 以内视频，大文件请用桌面版')
 if(duration!==undefined&&(!Number.isFinite(duration)||duration<=0))throw Error('视频时长无效，请换一个视频')
 let samples=await nativeAudioSamples(file,signal)
 if(!samples){
 const {withWasmEngine}=await import('./ffmpeg.wasm').catch(()=>{throw Error('语音处理引擎加载失败，请刷新网页后重试。')})
 samples=await withWasmEngine(async ff=>{try{signal.throwIfAborted();progress(2,'正在读取视频语音…');await ff.writeFile('transcript-source',new Uint8Array(await file.arrayBuffer()));if(await ff.exec(['-y','-i','transcript-source','-vn','-ac','1','-ar','16000','-f','f32le','transcript.raw'])!==0)throw Error('没有读取到音轨，请确认视频包含语音');signal.throwIfAborted();const data=await ff.readFile('transcript.raw');if(!(data instanceof Uint8Array))throw Error('音轨读取失败');return new Float32Array(data.slice().buffer)}finally{await ff.deleteFile('transcript-source').catch(()=>{});await ff.deleteFile('transcript.raw').catch(()=>{})}},signal)
 }
 duration=samples.length/16000;if(!Number.isFinite(duration)||duration<=0)throw Error('未读取到语音，请确认视频包含音轨')
 return cloudTranscript(samples,signal,(completed,total,text)=>progress(10+Math.round(completed/total*85),'正在提取视频文案…',undefined,text))
}

async function transcribeLinkWork(input:string,language:string,signal:AbortSignal,progress:(n:number,text:string,rows?:TranscriptResult['rows'],draftText?:string)=>void,resolved?:DownloadData):Promise<{title:string;result:TranscriptResult}>{
 const url=shareUrl(input);progress=transcriptReporter(progress);signal.throwIfAborted();progress(1,'正在解析视频链接…')
 if(isTauri()){
  const job=await invoke<string>('repair_begin');let off:(()=>void)|undefined
  const stop=()=>{void invoke('repair_cancel',{job}).catch(()=>{})};signal.addEventListener('abort',stop,{once:true})
  try{off=await listen<{job:string;progress:number;text:string;rows?:TranscriptResult['rows']}>('repair-progress',event=>{if(event.payload.job!==job)return;if(signal.aborted){stop();return}progress(event.payload.progress,event.payload.text,event.payload.rows)});signal.throwIfAborted();const prepared=await invoke<{title:string;duration:number}>('transcript_link_prepare',{job,url});signal.throwIfAborted();off();off=await listen<{job:string;progress:number;text:string;rows?:TranscriptResult['rows']}>('repair-progress',event=>{if(event.payload.job===job){if(signal.aborted){stop();return}progress(30+Math.round(event.payload.progress*.7),event.payload.text,event.payload.rows)}});signal.throwIfAborted();const text=await invoke<string>('repair_run',{job,spec:{title:prepared.title,mode:'transcribe',regions:[],width:16,height:16,start:0,end:prepared.duration,time:0,preview:false,speechLanguage:language}});signal.throwIfAborted();return {title:prepared.title,result:JSON.parse(text)}}finally{off?.();signal.removeEventListener('abort',stop);await invoke('repair_discard',{job}).catch(()=>{})}
 }
 let data=resolved
 if(!data){
 let response:Response;try{response=await fetch('/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url}),signal})}catch(e){if(signal.aborted)throw e;throw Error('视频链接解析服务连接失败，请重试。')}
 const json=await response.json().catch(()=>null)
 if(!response.ok||!json?.ok)throw Error(json?.error||'解析失败，请稍后重试')
 data=json.data as DownloadData
 }
 if(data.type==='image')throw Error('这是一条图集链接，请使用包含语音的视频')
 const existing=await existingTranscript(data,language,signal);if(existing)return {title:data.title||'视频文案',result:existing}
 const audio=transcriptMedia(data.formats),media=audio?.url||data.url
 if(!media)throw Error('没有读取到可识别的音视频，请换一条公开作品链接')
 progress(5,'正在读取视频语音…');const blob=await downloadMedia(`/api/proxy?url=${encodeURIComponent(media)}`,signal,n=>progress(5+Math.round(n*.25),'正在读取视频语音…'),fetch,200*1024*1024);signal.throwIfAborted()
 const result=await transcribeVideo(new File([blob],`source.${audio?.ext||'mp4'}`),undefined,signal,(n,text,rows,draftText)=>progress(30+Math.round(n*.7),text,rows,draftText),language)
 return {title:data.title||'视频文案',result}
}

const linkResults=new Map<string,{until:number;value:{title:string;result:TranscriptResult}}>()
export function transcribeLink(input:string,language:string,signal:AbortSignal,progress:(n:number,text:string,rows?:TranscriptResult['rows'],draftText?:string)=>void,resolved?:DownloadData){return measureFeature('transcribe_link',async()=>{signal.throwIfAborted();const key=shareUrl(input)+'|'+language,cached=linkResults.get(key);if(cached&&cached.until>Date.now())return cached.value;const value=await transcribeLinkWork(input,language,signal,progress,resolved);if(linkResults.size>=8)linkResults.delete(linkResults.keys().next().value!);linkResults.set(key,{until:Date.now()+300000,value});return value},signal)}
