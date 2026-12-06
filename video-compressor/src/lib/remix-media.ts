import {nativeAudioSamples} from './audio-samples'
import {withWasmEngine} from './ffmpeg.wasm'
import type {RemixRow} from './remix-plan'
export async function videoMetadata(url:string,signal:AbortSignal):Promise<{width:number;height:number;duration:number}>{
 return new Promise((resolve,reject)=>{
  const video=document.createElement('video'),timer=setTimeout(()=>finish(new Error('读取视频超时，请重试')),30_000)
  const stop=()=>finish(signal.reason||new DOMException('Stopped','AbortError'))
  const finish=(error?:unknown)=>{clearTimeout(timer);signal.removeEventListener('abort',stop);video.onloadedmetadata=null;video.onerror=null;if(error)reject(error);else if(!Number.isFinite(video.duration)||video.duration<=0||!video.videoWidth||video.duration>7200)reject(Error('请使用两小时以内的有效视频'));else resolve({width:video.videoWidth,height:video.videoHeight,duration:video.duration});video.removeAttribute('src');video.load()}
  video.onloadedmetadata=()=>finish();video.onerror=()=>finish(Error('无法读取视频，请换一个文件'));signal.addEventListener('abort',stop,{once:true});video.preload='metadata';video.src=url;if(signal.aborted)stop()
 })
}
export async function timedBrowserTranscript(file:File,duration:number,signal:AbortSignal,status:(text:string)=>void):Promise<RemixRow[]>{
 let samples=await nativeAudioSamples(file,signal)
 if(!samples)samples=await withWasmEngine(async ff=>{try{status('正在读取视频语音…');await ff.writeFile('remix-source',new Uint8Array(await file.arrayBuffer()));if(await ff.exec(['-y','-i','remix-source','-vn','-ar','16000','-ac','1','-f','f32le','remix.raw'])!==0)throw Error('未读取到语音，请确认视频包含音轨');const data=await ff.readFile('remix.raw');if(!(data instanceof Uint8Array))throw Error('音轨读取失败');return new Float32Array(data.slice().buffer)}finally{await ff.deleteFile('remix-source').catch(()=>{});await ff.deleteFile('remix.raw').catch(()=>{})}},signal)
 signal.throwIfAborted()
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./speech-worker.ts',import.meta.url),{type:'module'})
  const clean=()=>{signal.removeEventListener('abort',stop);worker.terminate()}
  const stop=()=>{clean();reject(signal.reason||new DOMException('Stopped','AbortError'))}
  worker.onmessage=e=>{if(e.data.type==='progress')status(e.data.text);else if(e.data.type==='error'){clean();reject(Error(e.data.error))}else if(e.data.type==='done'){clean();resolve(e.data.result.rows)}}
  worker.onerror=()=>{clean();reject(Error('语音识别失败，请重试'))};signal.addEventListener('abort',stop,{once:true})
  if(signal.aborted){stop();return}worker.postMessage({task:'transcribe',strictTiming:true,language:'auto',duration,samples:samples!.buffer},[samples!.buffer])
 })
}
export async function renderBrowserClip(file:File,size:{width:number;height:number},start:number,end:number,signal:AbortSignal,status:(text:string)=>void){
 if(file.size>200*1024*1024)throw Error('网页版支持 200 MB 以内视频，大文件请用桌面版')
 const scale=Math.min(1,1280/size.width,720/size.height),width=Math.max(8,Math.round(size.width*scale/2)*2),height=Math.max(8,Math.round(size.height*scale/2)*2)
 return withWasmEngine(async ff=>{
  try{status('正在生成短片…');await ff.writeFile('clip-source',new Uint8Array(await file.arrayBuffer()))
   if(await ff.exec(['-y','-ss',String(start),'-i','clip-source','-vf',`scale=${width}:${height},setsar=1,setpts=PTS-STARTPTS`,'-map','0:v:0','-map','0:a?','-t',String(end-start),'-r','24','-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-sn','-movflags','+faststart','clip.mp4'])!==0)throw Error('短片生成失败，请重试')
   signal.throwIfAborted();const data=await ff.readFile('clip.mp4');if(!(data instanceof Uint8Array)||data.length<1024)throw Error('短片生成失败，请重试');return new Blob([data.slice().buffer as ArrayBuffer],{type:'video/mp4'})
  }finally{for(const name of ['clip-source','clip.mp4'])await ff.deleteFile(name).catch(()=>{})}
 },signal)
}
