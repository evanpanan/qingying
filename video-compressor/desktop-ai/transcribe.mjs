import {nativeSpeechAvailable,transcribeNativeFast} from './speech-native.mjs'
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {launch} from './process.mjs'
import {transcribeSpeech,subtitles} from './translation-core.mjs'
import {prepareTranslationModels} from './translation-cache.mjs'
const emit=(progress,text,meta={})=>process.stdout.write(JSON.stringify({progress,text,...meta})+'\n')
export async function transcribeNative(spec){
 const duration=spec.end-spec.start
 if(!Number.isFinite(duration)||duration<=0||spec.start<0)throw Error('视频时长无效，请重新选择视频')
 const raw=join(dirname(spec.output),'transcript.raw');await mkdir(spec.cacheDir,{recursive:true});let rows=[]
 try{
  if(await nativeSpeechAvailable()){rows=await transcribeNativeFast(spec,emit)}else{
  await prepareTranslationModels(spec.cacheDir,text=>emit(2,text),{dub:false})
  for(let start=spec.start;start<spec.end;start+=60){
   const length=Math.min(60,spec.end-start),task=launch(spec.ffmpeg,['-y','-ss',String(start),'-i',spec.input,'-t',String(length),'-vn','-ac','1','-ar','16000','-f','f32le',raw]);task.child.stdin.end();task.child.stdout.resume();await task.done
   const bytes=await readFile(raw),samples=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
   const part=await transcribeSpeech(samples,length,{node:true,cacheDir:spec.cacheDir,language:spec.speechLanguage||'chinese',strictTiming:spec.strictTiming===true,progress:text=>emit(5+Math.round((start-spec.start)/duration*90),text)})
   rows.push(...part.map(r=>({...r,start:r.start+start-spec.start,end:r.end+start-spec.start})))
   emit(5+Math.round((start-spec.start+length)/duration*90),'正在提取视频文案…',{rows,time:start+length})
  }
  }
  if(!rows.length)throw Error('未识别到清晰人声，请确认视频有语音')
  await writeFile(spec.output,JSON.stringify({rows,text:rows.map(r=>r.text).join('\n'),srt:subtitles(rows)}));emit(100,'文案已提取')
 }finally{await rm(raw,{force:true})}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){try{await transcribeNative(JSON.parse(await readFile(process.argv[2],'utf8')))}catch(e){process.stderr.write((e.message||'文案提取失败')+'\n');process.exitCode=1}}
