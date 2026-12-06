import {captionLayout} from '../../desktop-ai/translation-render.mjs'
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
async function caption(text:string,width:number):Promise<Uint8Array>{
 const {font,lines,height}=captionLayout(text,width),canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('字幕绘制失败')
 ctx.font=`600 ${font}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.lineJoin='round';ctx.lineWidth=Math.max(3,font*.14);ctx.strokeStyle='#101710';ctx.fillStyle='white'
 lines.forEach((line,i)=>{const y=8+font+i*font*1.4;ctx.strokeText(line,width/2,y);ctx.fillText(line,width/2,y)})
 const blob=await new Promise<Blob>((yes,no)=>canvas.toBlob(b=>b?yes(b):no(Error('字幕绘制失败')),'image/png'));return new Uint8Array(await blob.arrayBuffer())
}
export async function renderBrowserClip(file:File,size:{width:number;height:number},start:number,end:number,rows:RemixRow[],signal:AbortSignal,status:(text:string)=>void){
 if(file.size>200*1024*1024)throw Error('网页版支持 200 MB 以内视频，大文件请用桌面版')
 const scale=Math.min(1,1280/size.width,720/size.height),width=Math.max(8,Math.round(size.width*scale/2)*2),height=Math.max(8,Math.round(size.height*scale/2)*2)
 return withWasmEngine(async ff=>{
  const files=['clip-source','clip.mp4'],args=['-y','-ss',String(start),'-i','clip-source'],filters=[`[0:v]scale=${width}:${height},setsar=1,setpts=PTS-STARTPTS[v0]`]
  try{status('正在生成短片字幕…');await ff.writeFile('clip-source',new Uint8Array(await file.arrayBuffer()))
   for(let i=0;i<rows.length;i++){signal.throwIfAborted();const row=rows[i],name=`clip-${i}.png`;files.push(name);await ff.writeFile(name,await caption(row.text,width));args.push('-i',name);filters.push(`[v${i}][${i+1}:v]overlay=x=0:y=H-h-${Math.max(8,Math.round(height*.035))}:enable='gte(t,${row.start.toFixed(3)})*lt(t,${row.end.toFixed(3)})':eof_action=repeat[v${i+1}]`)}
   status('正在生成短片…');if(await ff.exec([...args,'-filter_complex',filters.join(';'),'-map',`[v${rows.length}]`,'-map','0:a?','-t',String(end-start),'-r','24','-c:v','libx264','-preset','fast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-sn','-movflags','+faststart','clip.mp4'])!==0)throw Error('短片生成失败，请重试')
   signal.throwIfAborted();const data=await ff.readFile('clip.mp4');if(!(data instanceof Uint8Array)||data.length<1024)throw Error('短片生成失败，请重试');return new Blob([data.slice().buffer as ArrayBuffer],{type:'video/mp4'})
  }finally{for(const name of files)await ff.deleteFile(name).catch(()=>{})}
 },signal)
}
