export const WHISPER={id:'onnx-community/whisper-small',revision:'36050c46d777d46dc4b5f43f6d90574fc38f8732'}
export const KOKORO={id:'onnx-community/Kokoro-82M-v1.0-ONNX',revision:'1939ad2a8e416c0acfeecc08a694d14ef25f2231'}
export const VOICES={af_heart:'英文女声',am_michael:'英文男声'}
export function wav(samples,rate=24000){const bytes=new Uint8Array(44+samples.length*2),view=new DataView(bytes.buffer),text=(offset,value)=>{for(let i=0;i<value.length;i++)bytes[offset+i]=value.charCodeAt(i)};text(0,'RIFF');view.setUint32(4,bytes.length-8,true);text(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,samples.length*2,true);for(let i=0;i<samples.length;i++)view.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);return bytes}
export function timedText(output,duration,requireEnglish=true){
 const rows=(output.chunks||[]).map((item,index,all)=>({text:String(item.text||'').trim().replace(/\s+/g,' '),start:Math.max(0,Number(item.timestamp?.[0]??0)),end:Math.min(duration,Number(item.timestamp?.[1]??all[index+1]?.timestamp?.[0]??duration))})).filter(r=>r.text&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.end>r.start)
 const text=String(output.text||'').trim().replace(/\s+/g,' ')
 if(!text||(requireEnglish&&!/[A-Za-z]/.test(text)))throw new Error('未识别到可翻译的中文语音，请确认视频有清晰的人声')
 if(rows.length)return rows
 const sentences=text.match(/[^.!?]+[.!?]?/g)||[text],total=sentences.reduce((n,s)=>n+s.length,0);let position=0
 return sentences.map(sentence=>{const start=position;position+=duration*sentence.length/total;return {text:sentence.trim(),start,end:position}})
}
export function strictTimedText(output,duration){
 if(!Number.isFinite(duration)||duration<=0||!Array.isArray(output.chunks)||!output.chunks.length)throw Error('没有可用于选段的真实时间戳')
 const rows=output.chunks.filter(r=>String(r.text||'').trim()).map((r,i,all)=>{
  const start=r.timestamp?.[0],rawEnd=r.timestamp?.[1],end=rawEnd==null&&i===all.length-1?duration:rawEnd
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>duration+.2)throw Error('没有可用于选段的真实时间戳')
  return {text:String(r.text).trim(),start,end:Math.min(end,duration)}
 })
 if(!rows.length)throw Error('没有可用于选段的真实时间戳')
 return rows
}
export function subtitles(rows){const stamp=t=>{const ms=Math.round(Math.max(0,t)*1000);return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0')};return rows.map((r,i)=>`${i+1}\n${stamp(r.start)} --> ${stamp(r.end)}\n${r.text}\n`).join('\n')}
export function wrapCaption(text,max=48){
 const width=s=>Array.from(s).reduce((n,c)=>n+(/[^\u0000-\u00ff]/.test(c)?2:1),0),words=text.trim().split(/\s+/),lines=[];let line=''
 for(const word of words){
  if(width(word)>max){if(line){lines.push(line);line=''}for(const c of word){if(line&&width(line+c)>max){lines.push(line);line=''}line+=c}}
  else if(line&&width(line+' '+word)>max){lines.push(line);line=word}else line+=(line?' ':'')+word
 }
 if(line)lines.push(line);return lines
}

let engine=null
export async function translationEngine({node=false,cacheDir,progress=()=>{},dub=true}={}){
 if(engine&&(!dub||engine.tts))return engine
 const {env,pipeline,StyleTextToSpeech2Model,AutoTokenizer}=await import('@huggingface/transformers')

 env.allowLocalModels=false;env.remoteHost='https://hf-mirror.com';if(node&&cacheDir)env.cacheDir=cacheDir
 if(!node){env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.wasmPaths='/speech-runtime/'}
 const percents=new Map()
 const callback=item=>{if(item.status==='progress'){const percent=Math.floor((item.progress||0)/5)*5;if(percents.get(item.file)!==percent){percents.set(item.file,percent);progress(`正在准备本机模型 · ${item.file||''} ${percent}%`)}}}
 progress('首次使用正在准备语音模型…')
 const asr=engine?.asr||await pipeline('automatic-speech-recognition',WHISPER.id,{revision:WHISPER.revision,dtype:'q8',device:node?'cpu':'wasm',progress_callback:callback,session_options:{intraOpNumThreads:4}})
 engine={asr,tts:engine?.tts||null};if(!dub)return engine
 const {KokoroTTS}=await import('kokoro-js')
 progress('正在准备英文配音模型…')
 const options={revision:KOKORO.revision,dtype:'q8',device:node?'cpu':'wasm',progress_callback:callback,session_options:{intraOpNumThreads:4}}
 const model=await StyleTextToSpeech2Model.from_pretrained(KOKORO.id,options),tokenizer=await AutoTokenizer.from_pretrained(KOKORO.id,{revision:KOKORO.revision,progress_callback:callback})
 engine={asr,tts:new KokoroTTS(model,tokenizer)};return engine
}
export async function translateSpeech(samples,duration,{node=false,cacheDir,voice='af_heart',progress=()=>{},check=()=>{},dub=true,allowEmpty=false}={}){
 if(!VOICES[voice])throw new Error('请选择有效的英文配音')
 const {asr,tts}=await translationEngine({node,cacheDir,progress,dub});check();progress('正在识别中文并翻译为英文…')
 const silent=samples.every(value=>Math.abs(value)<.00001)
 if(silent&&allowEmpty)return {rows:[],audio:[]}
 const result=await asr(samples,{language:'chinese',task:'translate',return_timestamps:true,chunk_length_s:25,stride_length_s:4,max_new_tokens:384});check()
 if(allowEmpty&&!String(result.text||'').trim())return {rows:[],audio:[]}
 const rows=timedText(result,duration),audio=[]
 if(rows.length>80)throw new Error('字幕段落过多，请缩短处理时段')
 if(dub)for(let i=0;i<rows.length;i++){check();progress(`正在生成英文配音 ${i+1} / ${rows.length}…`);const generated=await tts.generate(rows[i].text,{voice,speed:1});check();audio.push({samples:generated.audio,rate:generated.sampling_rate||24000})}
 return {rows,audio}
}

export async function transcribeSpeech(samples,duration,{node=false,cacheDir,progress=()=>{},language='chinese',strictTiming=false}={}){
 if(samples.every(value=>Math.abs(value)<.00001))return []
 const {asr}=await translationEngine({node,cacheDir,progress,dub:false})
 progress('正在识别人声，保留原语言…')
 if(!['auto','chinese','english'].includes(language))throw Error('请选择视频语言')
 const sourceLanguage=language==='auto'?await detectSpeechLanguage(asr,samples):language
 const output=await asr(samples,{language:sourceLanguage,task:'transcribe',return_timestamps:true,chunk_length_s:25,stride_length_s:4,max_new_tokens:384})
 if(!String(output.text||'').trim())return []
 const rows=strictTiming?strictTimedText(output,duration):timedText(output,duration,false)
 validateTranscriptLanguage(rows,sourceLanguage)
 return rows
}

export function validateTranscriptLanguage(rows,language){
 const text=rows.map(row=>row.text).join(' ')
 if(['chinese','zh'].includes(language)&&/[A-Za-z]/.test(text)&&!/[\u3400-\u9fff]/.test(text))throw Error('识别结果与所选中文不符，请重试或改用桌面版。')
}

/** Transformers.js currently defaults an omitted language to English; explicitly decode the language token. */
export async function detectSpeechLanguage(asr,samples){
 const config=asr.model.generation_config
 const input=await asr.processor(samples.slice(0,30*16000))
 const output=await asr.model.generate({...input,decoder_input_ids:[[config.decoder_start_token_id]],max_new_tokens:1,return_timestamps:false,return_dict_in_generate:false})
 const token=Number(output.tolist()[0].at(-1))
 const entry=Object.entries(config.lang_to_id||{}).find(([,id])=>Number(id)===token)
 if(!entry)throw Error('请选择视频语言')
 return entry[0].replace(/^<\||\|>$/g,'')
}
