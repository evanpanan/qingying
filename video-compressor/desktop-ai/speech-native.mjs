import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile,stat,rename,rm,open} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'
import {launch} from './process.mjs'
export const SPEECH_MODEL={name:'ggml-small-q5_1.bin',size:190085487,sha:'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb'}
const hash=b=>createHash('sha256').update(b).digest('hex'),binary=fileURLToPath(new URL('./native/lightvid-whisper',import.meta.url))
export async function chooseSpeechSource(model=SPEECH_MODEL,fetcher=fetch){
 const hosts=['https://hf-mirror.com','https://huggingface.co'],controllers=hosts.map(()=>new AbortController())
 try{return await Promise.any(hosts.map(async(host,i)=>{const r=await fetcher(`${host}/ggerganov/whisper.cpp/resolve/main/${model.name}?lightvid_probe=${Date.now()}`,{headers:{Range:'bytes=0-0','Accept-Encoding':'identity'},signal:AbortSignal.any([controllers[i].signal,AbortSignal.timeout(12000)])});try{if(r.status!==206||r.headers.get('content-range')!==`bytes 0-0/${model.size}`)throw Error('invalid model range');return host}finally{await r.body?.cancel()}}))}catch{throw Error('语音模型下载失败，请检查网络后重试。')}finally{controllers.forEach(c=>c.abort())}
}
export async function nativeSpeechAvailable(){try{await stat(binary);return process.platform==='darwin'}catch{return false}}
export async function prepareNativeSpeech(cacheDir,progress){
 const model=SPEECH_MODEL,folder=join(cacheDir,'whisper-native'),target=join(folder,model.name),parts=target+'.parts',step=4*1024*1024,total=Math.ceil(model.size/step)
 try{const bytes=await readFile(target);if(bytes.length===model.size&&hash(bytes)===model.sha)return target}catch{}
 await mkdir(folder,{recursive:true});const lock=target+'.lock';let own=false
 while(!own){try{const f=await open(lock,'wx');await f.writeFile(String(process.pid));await f.close();own=true}catch(e){if(e.code!=='EEXIST')throw e;let pid;try{pid=Number(await readFile(lock,'utf8'));if(pid)process.kill(pid,0);else if(Date.now()-(await stat(lock)).mtimeMs>30000)throw Error('stale model lock')}catch{await rm(lock,{force:true});continue}progress(1,'正在准备语音模型…');await delay(300)}}
 try{try{const b=await readFile(target);if(b.length===model.size&&hash(b)===model.sha)return target}catch{}
 const selected=await chooseSpeechSource(model),hosts=[selected,...['https://hf-mirror.com','https://huggingface.co'].filter(h=>h!==selected)],failed=new Set();await mkdir(parts,{recursive:true});let complete=0,next=0
 async function part(i){const start=i*step,end=Math.min(model.size,start+step)-1,path=join(parts,String(i)),expected=end-start+1;try{if((await stat(path)).size===expected){complete+=expected;return}}catch{}
  let error;for(const host of [...hosts].sort((a,b)=>Number(failed.has(a))-Number(failed.has(b))))try{const r=await fetch(`${host}/ggerganov/whisper.cpp/resolve/main/${model.name}?lightvid_part=${i}`,{headers:{Range:`bytes=${start}-${end}`,'Accept-Encoding':'identity'},signal:AbortSignal.timeout(60000)});if(r.status!==206||r.headers.get('content-range')!==`bytes ${start}-${end}/${model.size}`){await r.body?.cancel();throw Error('模型分段无效')}const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length!==expected)throw Error('模型分段不完整');await writeFile(path+'.tmp',bytes);await rename(path+'.tmp',path);complete+=expected;progress(2,`首次下载语音模型 ${Math.round(complete/model.size*100)}%`);return}catch(e){failed.add(host);error=e}throw Error('语音模型下载失败，请重试以继续下载。',{cause:error})
 }
 progress(1,'首次下载语音模型…');await Promise.all(Array.from({length:6},async()=>{while(next<total)await part(next++)}))
 const output=await open(target+'.tmp','w');try{for(let i=0;i<total;i++)await output.write(await readFile(join(parts,String(i))))}finally{await output.close()}
 if(hash(await readFile(target+'.tmp'))!==model.sha){await rm(parts,{recursive:true,force:true});await rm(target+'.tmp',{force:true});throw Error('语音模型校验失败，请重试')}
 await rename(target+'.tmp',target);await rm(parts,{recursive:true,force:true});return target
 }finally{await rm(lock,{force:true})}
}
export async function transcribeNativeFast(spec,emit){
 const duration=spec.end-spec.start,model=await prepareNativeSpeech(spec.cacheDir,emit),raw=join(dirname(spec.output),'speech-native.raw'),rows=[];let completed=0
 try{for(let from=spec.start;from<spec.end;from+=900){const length=Math.min(900,spec.end-from),ff=launch(spec.ffmpeg,['-ss',String(from),'-i',spec.input,'-t',String(length),'-vn','-ac','1','-ar','16000','-f','f32le',raw]);emit(5+Math.round(completed/duration*90),'正在读取语音…',{engine:'whisper-native'});ff.child.stdin.end();ff.child.stdout.resume();await ff.done
   emit(5+Math.round(completed/duration*90),'正在识别语音…');let failure
   for(const backend of ['gpu','cpu']){
    const count=rows.length,task=launch(binary,[model,raw,spec.speechLanguage==='english'?'en':spec.speechLanguage==='auto'?'auto':'zh',backend],false);task.child.stdin.end()
    try{for await(const line of createInterface({input:task.child.stdout})){let item;try{item=JSON.parse(line)}catch{continue}if(item.row){const r=item.row,text=String(r.text||'').trim();if(text&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.end>r.start){rows.push({start:r.start+completed,end:Math.min(duration,r.end+completed),text});emit(5+Math.round((r.end+completed)/duration*90),'正在识别语音…',{rows,time:from+r.end})}}else if(Number.isFinite(item.progress))emit(5+Math.round((completed+length*item.progress/100)/duration*90),'正在识别语音…')}
     await task.done;failure=null;break
    }catch(error){failure=error;rows.splice(count);emit(5+Math.round(completed/duration*90),'正在识别语音…',{rows})}
   }
   if(failure)throw Error('语音识别失败，请重试或更换视频。')
   completed+=length
  }return rows
 }finally{await rm(raw,{force:true})}
}
