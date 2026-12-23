import {useEffect,useRef,useState} from 'react'
import {invoke,convertFileSrc} from '@tauri-apps/api/core'
import {open} from '@tauri-apps/plugin-dialog'
import {AudioLines,Languages,Scissors,Download,RotateCcw,History,Sparkles,Film,ArrowLeft,X} from 'lucide-react'
import {t,uiError,uiMessage} from '../i18n/core'
import {isTauri} from '../lib/env'
import {beginFeature} from '../lib/product-analytics'
import {DesktopRepair,type RepairFile} from '../lib/desktop-repair'
import {downloadMedia} from '../lib/download'
import {isMobileBrowser,canShareVideo} from '../lib/mobile-save'
import {translateVideo} from '../lib/translation'
import {videoMetadata,timedBrowserTranscript,renderBrowserClip} from '../lib/remix-media'
import {prepareRemixRows,validateClipPlans,type RemixRow,type ClipPlan} from '../lib/remix-plan'
import {rememberBrowserResult,type ResultRecord} from '../lib/result-history'
import {useDesktopTask} from '../lib/desktop-tasks'
import {takeCreationRequest,restoreCreationSource,saveCreationSource,type RemixSource} from '../lib/creation-entry'
import {readWorkspaceValue,writeWorkspaceValue} from '../lib/workspace-session'
import ResultHistory from './ResultHistory'
import './auto-remix.css'
import {languageKey,useVoices,voicesChanged} from '../lib/local-voice'
import {VoiceStudio,VoiceOptions,VoiceConsent,VoiceHint} from './VoiceStudio'
type Intent='language'|'clip'
type Prepared={file:RepairFile;url:string;width:number;height:number;duration:number}
type Result={url:string;id?:string;blob?:Blob;name:string;duration:number}
const outputName=(name:string)=>[...name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_')].map(c=>c.charCodeAt(0)<32?'_':c).join('').slice(0,90)+'_lightvid.mp4'
export default function AutoRemix({active=true}:{active?:boolean}){
 const [source,setSource]=useState<RemixSource|undefined>(undefined),sourceRef=useRef<RemixSource|undefined>(undefined),restored=useRef(false)
 const native=isTauri(),desktop=useRef(new DesktopRepair()),input=useRef<HTMLInputElement>(null),controller=useRef<AbortController|null>(null),locked=useRef(false),prepared=useRef<Prepared|null>(null),transcript=useRef<RemixRow[]|null>(null),plans=useRef<ClipPlan[]>([]),clipResults=useRef(new Map<string,Result>())
 const [history,setHistory]=useState(false),[intent,setIntent]=useState<Intent>('clip'),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState(''),[result,setResult]=useState<Result|null>(null),[maximum,setMaximum]=useState<30|60>(60),[planIndex,setPlanIndex]=useState(0),[candidates,setCandidates]=useState<ClipPlan[]>([]),[name,setName]=useState('')
 const voices=useVoices(native)
 const [studio,setStudio]=useState(false),[voiceBusy,setVoiceBusy]=useState(false),[voice,setVoice]=useState('af_heart'),[consent,setConsent]=useState(false)
 const voiceKey=languageKey(voice)
 function forgetVoice(id:string){
  if(id===voice){setVoice('af_heart');if(intent==='language')setResult(clipResults.current.get(languageKey('af_heart'))||null)}
 }
 useDesktopTask(busy,'create','AI 创作')
 const dispose=()=>{controller.current?.abort();desktop.current.dispose();if(prepared.current?.url.startsWith('blob:'))URL.revokeObjectURL(prepared.current.url);prepared.current=null;transcript.current=null;plans.current=[];for(const r of clipResults.current.values())if(r.blob)URL.revokeObjectURL(r.url);clipResults.current.clear()}
 useEffect(()=>{return()=>dispose()},[])
 useEffect(()=>{
  if(!active||busy||voiceBusy)return
  const consume=()=>{if(locked.current)return;const request=takeCreationRequest();if(!restored.current){restored.current=true;const saved=restoreCreationSource();if(!request?.source&&saved){sourceRef.current=saved;setSource(saved)}const mode=readWorkspaceValue('creation-intent');if(mode==='language'||mode==='clip')setIntent(mode)}
   if(!request)return
   setHistory(false);setStudio(false);setConsent(false)
   if(request.source&&request.source.url!==sourceRef.current?.url){dispose();sourceRef.current=request.source;setName('');setResult(null);setCandidates([]);setError('')}
   if(request.source){sourceRef.current=request.source;setSource(request.source);saveCreationSource(request.source)}
   setIntent(request.intent);writeWorkspaceValue('creation-intent',request.intent)
   setResult(clipResults.current.get(request.intent==='language'?voiceKey:`${maximum}:${planIndex}`)||null)
  };consume();window.addEventListener('lightvid:creation-source',consume);return()=>window.removeEventListener('lightvid:creation-source',consume)
 },[active,busy,maximum,planIndex,voiceBusy,voiceKey])
 async function prepare(signal:AbortSignal):Promise<Prepared>{
  if(prepared.current)return prepared.current
  setStatus('正在读取视频…')
  if(!source)throw Error('请先选择视频')
  let file:RepairFile,url:string
  if(native){const id=`remix-${crypto.randomUUID()}`,stop=()=>{void invoke('repair_cancel',{job:id}).catch(()=>{})};signal.addEventListener('abort',stop,{once:true});let path:string
   try{path=await invoke<string>('native_download',{url:source.url,taskId:id,outputFormat:'original',mediaUrl:source.mediaUrl,formatId:source.formatId,sourceExt:source.ext||'mp4',mediaType:'video',title:source.title});signal.throwIfAborted()}finally{signal.removeEventListener('abort',stop)}
   const opened=await desktop.current.open(path,signal);file=opened.file;url=opened.url
  }else{if(!source.mediaUrl)throw Error('此作品请使用桌面版下载');const blob=await downloadMedia(`/api/proxy?url=${encodeURIComponent(source.mediaUrl)}`,signal,()=>{},fetch,200*1024*1024);file=new File([blob],source.title+'.mp4',{type:blob.type});url=URL.createObjectURL(file)}
  try{const size=await videoMetadata(url,signal);signal.throwIfAborted();const value={file,url,...size};prepared.current=value;setName(source.title||file.name);return value}catch(e){if(url.startsWith('blob:'))URL.revokeObjectURL(url);throw e}
 }
 async function chooseFile(){
  if(locked.current)return
  if(!native){input.current?.click();return}
  try{const path=await open({multiple:false,filters:[{name:t('视频'),extensions:['mp4','mov','mkv','webm','m4v','avi']}]});if(typeof path!=='string')return;await importFile(path)}catch(e){setError(String(e))}
 }
 async function importFile(value:string|File){
  if(locked.current)return;setConsent(false);dispose();sourceRef.current=undefined;setSource(undefined);saveCreationSource();setResult(null);setCandidates([]);setError('');locked.current=true;setBusy(true);const abort=new AbortController();controller.current=abort
  try{let file:RepairFile,url:string;if(typeof value==='string'){const opened=await desktop.current.open(value,abort.signal);file=opened.file;url=opened.url}else{if(value.size>200*1024*1024)throw Error('网页版支持 200 MB 以内视频，大文件请用桌面版');file=value;url=URL.createObjectURL(value)}
   try{const size=await videoMetadata(url,abort.signal);prepared.current={file,url,...size};setName(file.name);transcript.current=null;plans.current=[];clipResults.current.clear()}catch(e){if(url.startsWith('blob:'))URL.revokeObjectURL(url);throw e}
  }catch(e){if(!abort.signal.aborted)setError(String(e))}finally{locked.current=false;setBusy(false);setStatus('')}
 }
 async function displayNative(id:string,title:string,duration:number):Promise<Result>{
  const records=await invoke<ResultRecord[]>('library_list'),record=records.find(x=>x.id===id);if(!record?.path)throw Error('未找到处理结果');return {id,url:convertFileSrc(record.path),name:title,duration}
 }
 async function renderPlan(p:Prepared,plan:ClipPlan,index:number,limit:30|60,signal:AbortSignal){
  const key=`${limit}:${index}`,cached=clipResults.current.get(key);if(cached){setResult(cached);return}
  const rows=transcript.current!,start=rows[plan.first].start,end=rows[plan.last].end
  let out:Result
  if(native){const id=await desktop.current.run(p.file,'clip',[],p.width,p.height,start,end,0,false,(_n,text)=>setStatus(text),signal,{subtitles:false});if(typeof id!=='string')throw Error('短片生成失败，请重试');out=await displayNative(id,plan.title,end-start)}
  else{const blob=await renderBrowserClip(p.file as File,p,start,end,signal,setStatus);await rememberBrowserResult(plan.title,'clip',blob).catch(()=>setError('成片已生成，历史未能保存，请先保存文件。'));out={blob,url:URL.createObjectURL(blob),name:plan.title,duration:end-start}}
  signal.throwIfAborted();clipResults.current.set(key,out);setResult(out)
 }
 async function run(next:Intent,index=0,limit:30|60=maximum){
  if(locked.current||next==='language'&&voice==='original'&&!consent)return;const cached=prepared.current&&limit===maximum?clipResults.current.get(next==='language'?voiceKey:`${limit}:${index}`):undefined;if(cached){setIntent(next);setResult(cached);return}if(next!==intent)setResult(null);const done=beginFeature(next==='language'?'subtitles_dubbing':'auto_clip');locked.current=true;setBusy(true);setError('');setIntent(next);const abort=new AbortController();controller.current=abort
  try{const p=await prepare(abort.signal)
   if(next==='language'){
    const cached=clipResults.current.get(voiceKey);if(cached){setResult(cached);done('success');return}
    let out:Result
    if(!native&&p.duration>60.001)throw Error('网页版视频翻译最多 60 秒，完整视频请使用桌面版')
    setStatus('正在生成英文视频…')
    if(native){const id=await desktop.current.run(p.file,'translate',[],p.width,p.height,0,p.duration,0,false,(_n,text)=>setStatus(text),abort.signal,{voice,voiceConsent:consent,removeRegions:false,repairMethod:'quick',subtitles:false,dub:true});if(typeof id!=='string')throw Error('翻译失败');out=await displayNative(id,p.file.name,p.duration)}
    else{const translated=await translateVideo(p.file as File,[],p.width,p.height,{start:0,end:p.duration,voice:'af_heart',removeRegions:false,repairMethod:'quick',subtitles:false,dub:true},(_n,text)=>setStatus(text),abort.signal);await rememberBrowserResult(p.file.name,'translate-dub',translated.blob).catch(()=>setError('成片已生成，历史未能保存，请先保存文件。'));out={url:URL.createObjectURL(translated.blob),blob:translated.blob,name:p.file.name,duration:p.duration}}
    clipResults.current.set(voiceKey,out);setResult(out)
   }else{
    if(!transcript.current){setStatus('正在识别语音和时间位置…');let rows:RemixRow[]
     if(native){const text=await desktop.current.run(p.file,'transcribe',[],p.width,p.height,0,p.duration,0,false,(_n,text)=>setStatus(text),abort.signal,{speechLanguage:'auto',strictTiming:true});if(typeof text!=='string')throw Error('语音识别失败，请重试');rows=JSON.parse(text).rows}
     else rows=await timedBrowserTranscript(p.file as File,p.duration,abort.signal,setStatus)
     transcript.current=prepareRemixRows(rows,p.duration)
    }
    let choices=plans.current
    if(!choices.length||limit!==maximum){setStatus('正在挑选完整片段…');const response=await fetch(native?'https://www.lightvid.app/api/remix-plan':'/api/remix-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rows:transcript.current,duration:p.duration,maximum:limit}),signal:AbortSignal.any([abort.signal,AbortSignal.timeout(55_000)])});const data=await response.json().catch(()=>null);if(!response.ok||!data?.ok)throw Error(data?.code==='CONFIG_MISSING'?'自动选段服务尚未配置':data?.code==='SERVICE_BUSY'?'自动选段服务繁忙，请稍后重试':data?.code==='PROVIDER_BALANCE_LOW'?'自动选段服务额度不足，请稍后重试':'自动选段失败，请重试');choices=validateClipPlans(data.clips,transcript.current!,limit);plans.current=choices;setCandidates(choices);setMaximum(limit);index=0}
    const selected=Math.min(index,choices.length-1);setPlanIndex(selected);await renderPlan(p,choices[selected],selected,limit,abort.signal)
   }
   done('success')
  }catch(e){done(abort.signal.aborted?'cancelled':'failed');if(!abort.signal.aborted)setError(e instanceof Error?e.message:String(e))}
  finally{locked.current=false;setBusy(false);setStatus('');if(native&&next==='language'&&voice!=='af_heart')voicesChanged()}
 }
 async function saveResult(downloadOnly=false){
  if(!result||busy)return
  try{
   if(native){if(result.id)await desktop.current.save(result.id,outputName(result.name));return}
   if(!downloadOnly&&result.blob&&isMobileBrowser()){
    const file=new File([result.blob],outputName(result.name),{type:'video/mp4'})
    if(canShareVideo({file,url:result.url})){await navigator.share({files:[file]});return}
   }
   const link=document.createElement('a');link.href=result.url;link.download=outputName(result.name);document.body.appendChild(link);link.click();link.remove()
  }catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setError(String(e))}
 }
 const shareable=Boolean(result?.blob&&isMobileBrowser()&&canShareVideo({file:new File([result.blob],outputName(result.name),{type:'video/mp4'}),url:result.url}))
 function launch(next:Intent){if(locked.current)return;setIntent(next);writeWorkspaceValue('creation-intent',next);setError('');setResult(clipResults.current.get(next==='language'?voiceKey:`${maximum}:${planIndex}`)||null)}
 const lastBlob=useRef<string|undefined>(undefined)
 useEffect(()=>{const prior=lastBlob.current;if(prior&&prior!==result?.url&&!Array.from(clipResults.current.values()).some(x=>x.url===prior))URL.revokeObjectURL(prior);lastBlob.current=result?.blob?result.url:undefined;return()=>{}},[result])
 useEffect(()=>()=>{if(lastBlob.current)URL.revokeObjectURL(lastBlob.current)},[])
 const Heading=native?'h2':'h1'
 return <section className="creation-page" aria-label={t('AI 创作工作区')}>
  <header className="creation-page-header"><Heading>{history?t('最近成片'):studio?t('音色工作室'):t('AI 创作')}</Heading>
   {voices&&!history&&<button className="remix-button voice-entry" disabled={busy||voiceBusy} onClick={()=>setStudio(s=>!s)}>{studio?<ArrowLeft size={16}/>:<AudioLines size={16}/>}{studio?t('返回创作'):t('音色工作室')}</button>}
   {!studio&&<button className="remix-button" onClick={()=>setHistory(value=>!value)}>{history?<ArrowLeft size={16}/>:<History size={16}/>} {history?t('返回创作'):t('最近成片')}</button>}</header>
  {voices&&<div className="voice-pane" hidden={!studio}><VoiceStudio status={voices} onBusy={setVoiceBusy} onForget={forgetVoice}/></div>}
  {history?<div className="creation-history"><ResultHistory version={clipResults.current.size}/></div>:studio?null:<div className="auto-remix">
   <input ref={input} type="file" accept="video/*,.mkv" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void importFile(file)}}/>
   <div className="remix-workspace">
    <div className="remix-controls">
     <div className="auto-remix-tools" role="group" aria-label={t('创作方式')}>
      <button className="remix-mode" aria-pressed={intent==='language'} disabled={busy} onClick={()=>launch('language')}><Languages size={21}/><span><strong>{t('视频翻译')}</strong><small>{t('英文配音')}</small></span></button>
      <button className="remix-mode" aria-pressed={intent==='clip'} disabled={busy} onClick={()=>launch('clip')}><Scissors size={21}/><span><strong>{t('智能切片')}</strong><small>{t('自动选段，生成短片')}</small></span></button>
     </div>
     <div className="remix-source"><Film size={18}/><span><small>{t('原视频')}</small><strong title={name||source?.title}>{name||source?.title||t('尚未选择视频')}</strong></span><button className="remix-button" disabled={busy} onClick={()=>void chooseFile()}>{name||source?t('更换'):t('选择视频')}</button></div>
     <div className="remix-options">{intent==='language'?<><strong>{t('中文 → 英文')}</strong>
     {voices&&<div className="voice-select">
      <select aria-label={t('配音音色')} value={voice} disabled={busy} onChange={e=>{
       const id=e.target.value;setVoice(id);setConsent(false);setError('');setResult(clipResults.current.get(languageKey(id))||null)
      }}>
       <option value="af_heart">{t('默认英文配音')}</option><option value="original">{t('保留原音色')}</option><VoiceOptions status={voices}/>
      </select>
      {voice==='original'&&<VoiceConsent value={consent} onChange={setConsent} disabled={busy||!name&&!source}/>}
      <VoiceHint status={voices} id={voice}/>
     </div>}<p>{t('配音会替换原声和背景音乐。')}</p>{!native&&<small>{t('每次最多 60 秒 · 200 MB')}</small>}</>:<><strong>{t('60 秒以内 · 保留原声')}</strong>{!native&&<small>{t('网页版支持 200 MB 以内视频')}</small>}</>}</div>
     {busy&&<div className="auto-remix-status" role="status"><span className="auto-remix-spinner"/><span>{uiMessage(status||'正在处理视频…')}</span></div>}
     {error&&<p role="alert" className="tool-error">{uiError(error)}</p>}
    </div>
    <div className="remix-preview-area">
     {result?<><video className="auto-remix-preview" key={result.url} src={result.url} controls playsInline preload="metadata"/><div className="auto-remix-result-heading"><strong>{result.name}</strong><span>{Math.round(result.duration)} {t('秒')}</span></div></>:prepared.current?<video className="auto-remix-preview remix-source-preview" src={prepared.current.url} controls playsInline preload="metadata"/>:<div className="auto-remix-empty"><Film size={36} strokeWidth={1.3}/><strong>{t('成片预览')}</strong><span>{t('生成后在这里预览和保存')}</span></div>}
    </div>
   </div>
   <footer className="auto-remix-result-actions">
    <span className="creation-task-label">{busy?t('处理中'):result?t('成片已生成'):t('选择视频后生成成片')}</span>
    <div className="remix-footer-actions">{busy?<button className="remix-button" onClick={()=>controller.current?.abort()}><X size={16}/>{t('停止')}</button>:result?<>{intent==='clip'&&<><button className="remix-button" disabled={candidates.length<2} onClick={()=>void run('clip',(planIndex+1)%candidates.length)}><RotateCcw size={15}/>{t('换个版本')}</button>{maximum===60&&result.duration>30&&<button className="remix-button" onClick={()=>void run('clip',0,30)}>{t('更短一点')}</button>}</>}{shareable&&<button className="remix-button" onClick={()=>void saveResult(true)}>{t('下载文件')}</button>}<button className="remix-button remix-primary" onClick={()=>void saveResult()}><Download size={17}/>{shareable?t('保存到手机'):t('保存成片')}</button></>:<button className="remix-button remix-primary" disabled={intent==='language'&&voice==='original'&&!consent&&Boolean(prepared.current||source)} onClick={()=>prepared.current||source?void run(intent):void chooseFile()}>{prepared.current||source?<><Sparkles size={17}/>{intent==='language'?t('生成英文视频'):t('生成短片')}</>:<><Film size={17}/>{t('选择视频')}</>}</button>}</div>
   </footer>
  </div>}
 </section>
}
