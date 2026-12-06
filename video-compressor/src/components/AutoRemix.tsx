import {useEffect,useRef,useState} from 'react'
import {invoke,convertFileSrc} from '@tauri-apps/api/core'
import {open} from '@tauri-apps/plugin-dialog'
import {Languages,Scissors,Download,RotateCcw,History,Plus,X} from 'lucide-react'
import {t,uiError,uiMessage} from '../i18n/core'
import {isTauri} from '../lib/env'
import {beginFeature} from '../lib/product-analytics'
import {DesktopRepair,type RepairFile} from '../lib/desktop-repair'
import {downloadMedia} from '../lib/download'
import {isMobileBrowser,canShareVideo} from '../lib/mobile-save'
import {translateVideo} from '../lib/translation'
import {videoMetadata,timedBrowserTranscript,renderBrowserClip} from '../lib/remix-media'
import {prepareRemixRows,validateClipPlans,clipRows,type RemixRow,type ClipPlan} from '../lib/remix-plan'
import {rememberBrowserResult,type ResultRecord} from '../lib/result-history'
import {useDesktopTask,useDesktopBusy} from '../lib/desktop-tasks'
import WorkbenchPanel from './WorkbenchPanel'
import ResultHistory from './ResultHistory'
import './auto-remix.css'
type Intent='language'|'clip'
export interface RemixSource {url:string;mediaUrl?:string;formatId?:string;ext?:string;title:string}
type Prepared={file:RepairFile;url:string;width:number;height:number;duration:number}
type Result={url:string;id?:string;blob?:Blob;name:string;duration:number}
const outputName=(name:string)=>[...name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_')].map(c=>c.charCodeAt(0)<32?'_':c).join('').slice(0,90)+'_lightvid.mp4'
export default function AutoRemix({source}:{source?:RemixSource}){
 const native=isTauri(),otherBusy=useDesktopBusy(),desktop=useRef(new DesktopRepair()),input=useRef<HTMLInputElement>(null),controller=useRef<AbortController|null>(null),locked=useRef(false),prepared=useRef<Prepared|null>(null),transcript=useRef<RemixRow[]|null>(null),plans=useRef<ClipPlan[]>([]),clipResults=useRef(new Map<string,Result>())
 const previousSource=useRef(source?.url)
 const [visible,setVisible]=useState(false),[history,setHistory]=useState(false),[intent,setIntent]=useState<Intent>('clip'),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState(''),[result,setResult]=useState<Result|null>(null),[maximum,setMaximum]=useState<30|60>(60),[planIndex,setPlanIndex]=useState(0),[candidates,setCandidates]=useState<ClipPlan[]>([]),[name,setName]=useState('')
 useDesktopTask(busy,'download','AI 创作')
 const dispose=()=>{controller.current?.abort();desktop.current.dispose();if(prepared.current?.url.startsWith('blob:'))URL.revokeObjectURL(prepared.current.url);prepared.current=null;transcript.current=null;plans.current=[];for(const r of clipResults.current.values())if(r.blob)URL.revokeObjectURL(r.url);clipResults.current.clear()}
 useEffect(()=>{return()=>dispose()},[])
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
  if(locked.current)return;dispose();setResult(null);setCandidates([]);setError('');locked.current=true;setBusy(true);const abort=new AbortController();controller.current=abort
  try{let file:RepairFile,url:string;if(typeof value==='string'){const opened=await desktop.current.open(value,abort.signal);file=opened.file;url=opened.url}else{if(value.size>200*1024*1024)throw Error('网页版支持 200 MB 以内视频，大文件请用桌面版');file=value;url=URL.createObjectURL(value)}
   try{const size=await videoMetadata(url,abort.signal);prepared.current={file,url,...size};setName(file.name);transcript.current=null;plans.current=[];clipResults.current.clear()}catch(e){if(url.startsWith('blob:'))URL.revokeObjectURL(url);throw e}
  }catch(e){if(!abort.signal.aborted)setError(String(e))}finally{locked.current=false;setBusy(false);setStatus('')}
 }
 async function displayNative(id:string,title:string,duration:number):Promise<Result>{
  const records=await invoke<ResultRecord[]>('library_list'),record=records.find(x=>x.id===id);if(!record?.path)throw Error('未找到处理结果');return {id,url:convertFileSrc(record.path),name:title,duration}
 }
 async function renderPlan(p:Prepared,plan:ClipPlan,index:number,limit:30|60,signal:AbortSignal){
  const key=`${limit}:${index}`,cached=clipResults.current.get(key);if(cached){setResult(cached);return}
  const rows=transcript.current!,selectedRows=clipRows(rows,plan),start=rows[plan.first].start,end=rows[plan.last].end
  if(selectedRows.length>120)throw Error('字幕片段过多，请生成更短版本')
  let out:Result
  if(native){const id=await desktop.current.run(p.file,'clip',[],p.width,p.height,start,end,0,false,(_n,text)=>setStatus(text),signal,{clipRows:selectedRows});if(typeof id!=='string')throw Error('短片生成失败，请重试');out=await displayNative(id,plan.title,end-start)}
  else{const blob=await renderBrowserClip(p.file as File,p,start,end,selectedRows,signal,setStatus);await rememberBrowserResult(plan.title,'clip',blob).catch(()=>setError('成片已生成，历史未能保存，请先保存文件。'));out={blob,url:URL.createObjectURL(blob),name:plan.title,duration:end-start}}
  signal.throwIfAborted();clipResults.current.set(key,out);setResult(out)
 }
 async function run(next:Intent,index=0,limit:30|60=maximum){
  if(locked.current)return;const cached=prepared.current&&previousSource.current===source?.url&&limit===maximum?clipResults.current.get(next==='language'?'language':`${limit}:${index}`):undefined;if(cached){setIntent(next);setVisible(true);setResult(cached);return}if(next!==intent)setResult(null);const done=beginFeature(next==='language'?'subtitles_dubbing':'auto_clip');locked.current=true;setBusy(true);setError('');setIntent(next);setVisible(true);const abort=new AbortController();controller.current=abort
  try{const p=await prepare(abort.signal)
   if(next==='language'){
    const cached=clipResults.current.get('language');if(cached){setResult(cached);done('success');return}
    let out:Result
    if(!native&&p.duration>60.001)throw Error('网页版视频翻译最多 60 秒，完整视频请使用桌面版')
    setStatus('正在生成英文视频…')
    if(native){const id=await desktop.current.run(p.file,'translate',[],p.width,p.height,0,p.duration,0,false,(_n,text)=>setStatus(text),abort.signal,{voice:'af_heart',removeRegions:false,repairMethod:'quick',subtitles:true,dub:true});if(typeof id!=='string')throw Error('翻译失败');out=await displayNative(id,p.file.name,p.duration)}
    else{const translated=await translateVideo(p.file as File,[],p.width,p.height,{start:0,end:p.duration,voice:'af_heart',removeRegions:false,repairMethod:'quick',subtitles:true,dub:true},(_n,text)=>setStatus(text),abort.signal);await rememberBrowserResult(p.file.name,'translate',translated.blob).catch(()=>setError('成片已生成，历史未能保存，请先保存文件。'));out={url:URL.createObjectURL(translated.blob),blob:translated.blob,name:p.file.name,duration:p.duration}}
    clipResults.current.set('language',out);setResult(out)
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
  finally{locked.current=false;setBusy(false);setStatus('')}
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
 function close(){setVisible(false)}
 function launch(next:Intent){if(!locked.current&&previousSource.current!==source?.url){dispose();previousSource.current=source?.url;setResult(null);setName('');setCandidates([])}setIntent(next);setVisible(true);if(source||prepared.current)void run(next)}
 const lastBlob=useRef<string|undefined>(undefined)
 useEffect(()=>{const prior=lastBlob.current;if(prior&&prior!==result?.url&&!Array.from(clipResults.current.values()).some(x=>x.url===prior))URL.revokeObjectURL(prior);lastBlob.current=result?.blob?result.url:undefined;return()=>{}},[result])
 useEffect(()=>()=>{if(lastBlob.current)URL.revokeObjectURL(lastBlob.current)},[])
 return <>
  {source?<div className="auto-remix-entry" role="group" aria-label={t('AI 创作')}><button className="quiet-button" disabled={otherBusy||busy} onClick={()=>launch('language')}><Languages size={16}/>{t('视频翻译')}</button><button className="quiet-button" disabled={otherBusy||busy} onClick={()=>launch('clip')}><Scissors size={16}/>{t('智能切片')}</button></div>:<div className="auto-remix-entry"><button className="quiet-button" disabled={otherBusy||busy} onClick={()=>setVisible(true)}><Plus size={15}/>{t('AI 创作')}</button><button className="quiet-button" onClick={()=>setHistory(true)}><History size={15}/>{t('最近成片')}</button></div>}
  {busy&&!visible&&<button className="quiet-button" onClick={()=>setVisible(true)}>{t('查看处理进度')}</button>}
  {visible&&<WorkbenchPanel title={t('AI 创作')} className="auto-remix-panel" onClose={close}><div className="auto-remix">
   <input ref={input} type="file" accept="video/*,.mkv" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void importFile(file)}}/>
   <div className="auto-remix-tools"><button className="quiet-button" aria-pressed={intent==='language'} disabled={busy} onClick={()=>launch('language')}><Languages size={16}/>{t('视频翻译')}</button><button className="quiet-button" aria-pressed={intent==='clip'} disabled={busy} onClick={()=>launch('clip')}><Scissors size={16}/>{t('智能切片')}</button>{!source&&<button className="quiet-button" disabled={busy} onClick={()=>void chooseFile()}>{name?t('换个视频'):t('选择视频')}</button>}</div>
   {intent==='language'&&<small className="auto-remix-note">{t('中文 → 英文')} · {t('配音会替换原声和背景音乐。')}</small>}
   {name&&<strong className="auto-remix-name" title={name}>{name}</strong>}
   {!busy&&!result&&<div className="auto-remix-empty"><p>{intent==='language'?t('中文 → 英文 · 自动配音和字幕'):t('自动选段、剪辑和添加字幕')}</p>{!native&&<small>{intent==='language'?t('每次最多 60 秒 · 200 MB'):t('网页版支持 200 MB 以内视频')}</small>}{prepared.current||source?<button className="primary-button" onClick={()=>void run(intent)}>{intent==='language'?t('生成英文视频'):t('生成短片')}</button>:<button className="primary-button" onClick={()=>void chooseFile()}>{t('选择视频')}</button>}</div>}
   {busy&&<div className="auto-remix-status" role="status"><span className="auto-remix-spinner"/>{uiMessage(status||'正在处理视频…')}<button className="quiet-button" onClick={()=>controller.current?.abort()}><X size={14}/>{t('停止')}</button></div>}
   {error&&<p role="alert" className="tool-error">{uiError(error)}</p>}
   {result&&<><video className="auto-remix-preview" key={result.url} src={result.url} controls playsInline preload="metadata"/><div className="auto-remix-result-heading"><strong>{result.name}</strong><span>{Math.round(result.duration)} {t('秒')}</span></div><div className="auto-remix-result-actions"><button className="primary-button" disabled={busy} onClick={()=>void saveResult()}><Download size={16}/>{shareable?t('保存到手机'):t('保存成片')}</button>{shareable&&<button className="quiet-button" disabled={busy} onClick={()=>void saveResult(true)}>{t('下载文件')}</button>}{intent==='clip'&&<><button className="quiet-button" disabled={busy||candidates.length<2} onClick={()=>void run('clip',(planIndex+1)%candidates.length)}><RotateCcw size={15}/>{t('换个版本')}</button>{maximum===60&&result.duration>30&&<button className="quiet-button" disabled={busy} onClick={()=>void run('clip',0,30)}>{t('更短一点')}</button>}</>}</div></>}
  </div></WorkbenchPanel>}
  {history&&<WorkbenchPanel title={t('最近成片')} onClose={()=>setHistory(false)}><ResultHistory version={1}/></WorkbenchPanel>}
 </>
}
