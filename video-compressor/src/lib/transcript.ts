import {isTauri} from './env'
import {subtitles,type SpeechRow} from '../../desktop-ai/translation-core.mjs'
export interface TranscriptResult {rows:SpeechRow[];text:string;srt:string}
export interface TranscriptSource {url:string;title:string;mediaUrl?:string}
let source:TranscriptSource|null=null
export function offerTranscript(value:TranscriptSource){source=value;window.dispatchEvent(new Event('lightvid:transcribe'));if(!isTauri())window.location.hash='transcribe'}
export function takeTranscript(){const value=source;source=null;return value}
export async function transcribeVideo(file:File,duration:number,signal:AbortSignal,progress:(n:number,text:string,rows?:SpeechRow[])=>void,language='chinese'):Promise<TranscriptResult>{
 if(file.size>200*1024*1024)throw Error('网页版支持 200 MB 以内视频，大文件请用桌面版')
 if(!Number.isFinite(duration)||duration<=0)throw Error('视频时长无效，请换一个视频')
 const {withWasmEngine}=await import('./ffmpeg.wasm')
 const samples=await withWasmEngine(async ff=>{try{signal.throwIfAborted();progress(2,'正在读取视频语音…');await ff.writeFile('transcript-source',new Uint8Array(await file.arrayBuffer()));if(await ff.exec(['-y','-i','transcript-source','-vn','-ac','1','-ar','16000','-f','f32le','transcript.raw'])!==0)throw Error('没有读取到音轨，请确认视频包含语音');signal.throwIfAborted();const data=await ff.readFile('transcript.raw');if(!(data instanceof Uint8Array))throw Error('音轨读取失败');return new Float32Array(data.slice().buffer)}finally{await ff.deleteFile('transcript-source').catch(()=>{});await ff.deleteFile('transcript.raw').catch(()=>{})}})
 return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./speech-worker.ts',import.meta.url),{type:'module'});const close=()=>{worker.terminate();signal.removeEventListener('abort',stop)};const stop=()=>{close();reject(new Error('已停止提取'))};signal.addEventListener('abort',stop,{once:true});if(signal.aborted){stop();return}worker.onerror=e=>{close();reject(Error(e.message||'语音引擎不可用'))};worker.onmessage=e=>{const v=e.data;if(v.type==='progress')progress(v.progress||8,v.text,v.rows);else if(v.type==='error'){close();reject(Error(v.error))}else if(v.type==='done'){close();const rows=v.result.rows;resolve({rows,text:rows.map((r:SpeechRow)=>r.text).join('\n'),srt:subtitles(rows)})}};worker.postMessage({task:'transcribe',language,samples:samples.buffer,duration},[samples.buffer])})
}
