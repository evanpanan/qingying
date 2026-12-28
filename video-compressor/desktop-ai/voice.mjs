import {copyFile,mkdir,readFile,readdir,rename,rm,writeFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createInterface} from 'node:readline'
import {ensureModel,modelStatus,removeModel} from './voice-cache.mjs'
import {transcribeNativeFast} from './speech-native.mjs'
import {wav} from './translation-core.mjs'
import {chooseReference,isolateVoice,finishVoice,polishWav} from './voice-audio.mjs'
import {launch} from './process.mjs'

const binary=fileURLToPath(new URL('./native/lightvid-voice',import.meta.url))
const styles={
 warm:'A warm, gentle adult female voice. Natural conversational delivery, clear pronunciation, medium pace.',
 deep:'A deep, calm adult male voice, clear enunciation, relaxed storytelling rhythm.',
 documentary:'A composed documentary narrator, mature, resonant and precise with measured pauses.'
}
const profile=id=>/^saved-[a-f0-9-]{36}$/.test(id)
const emit=text=>console.log(JSON.stringify({text,progress:0}))
const library=spec=>join(spec.voiceRoot,'samples')
async function readSample(folder){
 const {transcript,label}=JSON.parse(await readFile(join(folder,'sample.json'),'utf8'))
 return {reference:join(folder,'sample.wav'),transcript,label}
}
export async function referenceSample(spec,folder,progress){
 if(!spec.voiceConsent)throw Error('请确认音色使用授权')
 progress('正在提取音色…')
 const start=spec.start??0,duration=Math.min(30,(spec.end??Infinity)-start)
 if(!(duration>=3))throw Error('请使用至少 3 秒的清晰人声')
 const task=launch(spec.ffmpeg,['-ss',String(start),'-i',spec.input,'-t',String(duration),
  '-vn','-ac','2','-ar','24000','-f','f32le','pipe:1'])
 task.child.stdin.end()
 const chunks=[]
 for await(const chunk of task.child.stdout)chunks.push(chunk)
 await task.done
 const raw=Buffer.concat(chunks)
 const audio=isolateVoice(new Float32Array(raw.buffer,raw.byteOffset,raw.length/4))
 // Reuse the existing private scratch path so cancellation cleanup covers it too.
 const reference=join(folder,'sample.wav')
 try{
  await writeFile(reference,wav(audio.samples),{mode:0o600})
  const rows=await transcribeNativeFast({...spec,input:reference,output:join(folder,'temp'),
   start:0,end:audio.samples.length/24000,speechLanguage:'auto'},(_,text)=>progress(text))
  const chosen=chooseReference(rows,audio,audio.samples.length>=30*24000)
  const clip=audio.samples.slice(Math.round(chosen.start*24000),Math.round(chosen.end*24000))
  await writeFile(reference,wav(finishVoice(clip,true)))
  return {reference,transcript:chosen.transcript}
 }catch(error){await rm(reference,{force:true});throw error}
}
export async function prepareVoice(spec,folder,progress){
 const id=spec.voice
 let options
 if(id==='original')options=await referenceSample(spec,folder,progress)
 else if(profile(id))options=await readSample(join(library(spec),id))
 else if(Object.hasOwn(styles,id))options={style:styles[id]}
 else throw Error('请选择有效的音色')
 progress('正在校验音色模型…')
 const model=await ensureModel(spec.voiceRoot,options.style?'design':'clone',progress)
 return {model,...options}
}
export async function synthesize(voice,lines,folder,language,progress){
 const request=join(folder,'voice.json')
 await writeFile(request,JSON.stringify({...voice,lines,language}),{mode:0o600})
 progress('正在生成语音…')
 try{
  const task=launch(binary,[request],false);task.child.stdin.end()
  for await(const line of createInterface({input:task.child.stdout})){
   const m=/^generated (\d+)$/.exec(line)
   if(m)progress('已生成语音 · '+m[1]+'/'+lines.length)
  }
  await task.done
  if(voice.reference){
   for(let i=0;i<lines.length;i++){
    const path=join(folder,'speech-'+i+'.wav')
    await writeFile(path,polishWav(await readFile(path)))
   }
  }
 }catch{throw Error('语音生成失败，请重试')}finally{await rm(request,{force:true})}
}
export async function voiceRequest(spec){
 const {voiceRoot,action,voice}=spec,folder=dirname(spec.output)
 if(action==='status'){
  const ids=await readdir(library(spec)).catch(e=>{if(e.code!=='ENOENT')throw e;return []})
  const samples=[]
  for(const id of ids.filter(profile)){
   const sample=await readSample(join(library(spec),id)).catch(()=>null)
   if(sample)samples.push({id,label:sample.label})
  }
  return {models:await modelStatus(voiceRoot),samples}
 }
 if(action==='remove')return removeModel(voiceRoot,voice)
 if(action==='forget'&&profile(voice))return rm(join(library(spec),voice),{recursive:true,force:true})
 if(action!=='generate'||!spec.text?.trim()||spec.text.length>300)throw Error('请输入 300 字以内的文案')
 const prepared=await prepareVoice(spec,folder,emit)
 await synthesize(prepared,[spec.text],folder,/[ぁ-ヿ]/.test(spec.text)?'Japanese':/[一-鿿]/.test(spec.text)?'Chinese':'English',emit)
 await rename(join(folder,'speech-0.wav'),spec.output)
 if(spec.remember&&(voice==='original'||prepared.style)){
  const id='saved-'+randomUUID(),dest=join(library(spec),id)
  await mkdir(dest,{recursive:true,mode:0o700})
  try{
   await copyFile(prepared.reference||spec.output,join(dest,'sample.wav'))
   await writeFile(join(dest,'sample.json'),JSON.stringify({transcript:prepared.transcript||spec.text,label:spec.label.slice(0,80)}),{mode:0o600})
  }catch(e){await rm(dest,{recursive:true,force:true});throw e}
  return {id}
 }
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const spec=JSON.parse(await readFile(process.argv[2],'utf8'))
 try{console.log(JSON.stringify({result:await voiceRequest(spec)||{}}))}
 catch(e){process.stderr.write((/^[\u4e00-\u9fff]/.test(e.message)&&!e.message.includes('/')?e.message:'音色处理失败，请重试'));process.exitCode=1}
 finally{await rm(join(dirname(spec.output),'sample.wav'),{force:true})}
}
