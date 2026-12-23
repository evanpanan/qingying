import {useEffect,useRef,useState} from 'react'
import {convertFileSrc,invoke} from '@tauri-apps/api/core'
import {open,confirm} from '@tauri-apps/plugin-dialog'
import {AudioLines,Check,Download,FolderOpen,Trash2,X} from 'lucide-react'
import {t,uiMessage,uiError} from '../i18n/core'
import {useDesktopBusy,useDesktopTask} from '../lib/desktop-tasks'
import {discardVoice,useVoices,voicePack,voicePresets,voiceRequest,type VoiceStatus} from '../lib/local-voice'
import './voice-studio.css'

export function VoiceHint({status,id}:{status:VoiceStatus;id:string}){
 if(id==='af_heart')return null
 const size=status.models[voicePack(id)].remaining
 return <small>{size?t('首次使用需下载约 {0} GB',[(size/1e9).toFixed(2)]):t('模型已就绪 · 本机生成')}</small>
}
export function VoiceConsent({value,onChange,disabled}:{value:boolean;onChange:(v:boolean)=>void;disabled:boolean}){
 return <label className="voice-check"><input type="checkbox" disabled={disabled} checked={value} onChange={e=>onChange(e.target.checked)}/>{t('这是我的声音，或已获授权')}</label>
}
export function VoiceOptions({status}:{status:VoiceStatus}){
 return <>{Object.entries(voicePresets).map(([id,label])=><option key={id} value={id}>{t(label)}</option>)}
 {status.samples.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</>
}

export function VoiceStudio({status,onBusy,onForget}:{status:VoiceStatus;onBusy:(busy:boolean)=>void;onForget:(id:string)=>void}){
 const [voice,choose]=useState('original'),[path,setPath]=useState(''),[consent,allow]=useState(false),[remember,setRemember]=useState(false)
 const [text,setText]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState(''),[working,setWorking]=useState(false)
 const [preview,setPreview]=useState<{job:string;url:string}>()
 const controller=useRef<AbortController|null>(null)
 const demo=t('清晨的阳光穿过树叶，新的一天开始了。和我一起，去看看更远的风景。')
 const original=voice==='original',name=path.split('/').pop(),saved=voice.startsWith('saved-')
 useDesktopTask(working,'create','音色生成')
 useEffect(()=>()=>{controller.current?.abort()},[])
 useEffect(()=>()=>{if(preview)void discardVoice(preview.job)},[preview])
 function select(id:string){choose(id);setPreview(undefined);setRemember(false);setError('');setMessage('')}
 async function pick(){
  try{
   const value=await open({multiple:false,filters:[{name:t('音频或视频'),extensions:['mp4','mov','mkv','webm','m4v','avi','wav','mp3','m4a','flac','aac','ogg']}]})
   if(typeof value==='string'){setPath(value);setPreview(undefined);allow(false);setError('')}
  }catch(e){setError(String(e))}
 }
 async function generate(){
  if(controller.current)return
  const abort=new AbortController();controller.current=abort;onBusy(true);setWorking(true);setError('');setMessage('')
  const label=(original?name:t(voicePresets[voice as keyof typeof voicePresets]||''))+' · '+new Date().toLocaleTimeString()
  try{
   const {job,data}=await voiceRequest<{path:string}>({action:'generate',voice,text:text.trim()||demo,input:original?path:undefined,voiceConsent:original&&consent,remember:remember&&!saved,label},abort.signal,setMessage)
   setPreview({job,url:convertFileSrc(data.path)});setRemember(false)
  }catch(e){if(!abort.signal.aborted)setError(String(e))}
  finally{controller.current=null;setWorking(false);onBusy(false);setMessage('')}
 }
 async function forget(){
  if(!await confirm(t('删除此音色和本机样本？'),{kind:'warning',okLabel:t('删除'),cancelLabel:t('取消')}))return
  try{await voiceRequest({action:'forget',voice});onForget(voice);select('original')}catch(e){setError(String(e))}
 }
 return <div className="voice-studio">
  <div className="voice-list">
   <strong>{t('音色复刻')}</strong>
   <button className="voice-choice" disabled={working} onClick={()=>select('original')} aria-pressed={original}><AudioLines size={17}/>{t('从音视频提取')}</button>
   <strong>{t('原创音色')}</strong>
   {Object.entries(voicePresets).map(([id,label])=><button className="voice-choice voice-preset" key={id} disabled={working} aria-pressed={voice===id} onClick={()=>select(id)}>{t(label)}{voice===id&&<Check size={16}/>}</button>)}
   {!!status.samples.length&&<strong>{t('我的音色')}</strong>}
   {status.samples.map(s=><button className="voice-choice" key={s.id} title={s.label} disabled={working} aria-pressed={voice===s.id} onClick={()=>select(s.id)}>{s.label}</button>)}
  </div>
  <div className="voice-form">
   {original&&<><button disabled={working} className="voice-pick" onClick={()=>void pick()}><FolderOpen size={21}/>{name||t('选择音频或视频')}</button>
    <VoiceConsent value={consent} onChange={allow} disabled={working||!path}/></>}
   {saved&&<button className="remix-button" disabled={working} onClick={()=>void forget()}><Trash2 size={15}/>{t('删除音色')}</button>}
   <label>{t('配音文案')}<textarea disabled={working} maxLength={300} value={text} placeholder={demo} onChange={e=>setText(e.target.value)}/></label>
   {!saved&&<label className="voice-check"><input type="checkbox" checked={remember} disabled={working} onChange={e=>setRemember(e.target.checked)}/>{t('将样本保存到本机「我的音色」')}</label>}
   <div className="voice-actions">
    {working?<button className="remix-button" onClick={()=>controller.current?.abort()}><X size={15}/>{t('停止')}</button>:<button className="remix-button remix-primary voice-generate" disabled={original&&(!path||!consent)} onClick={()=>void generate()}><AudioLines size={17}/>{text.trim()?t('生成配音'):t('用示例试听')}</button>}
    {working?<span role="status">{uiMessage(message||'正在处理…')}</span>:<VoiceHint status={status} id={voice}/>}
   </div>
   {error&&<p role="alert" className="tool-error">{uiError(error)}</p>}
   {preview&&<div className="voice-actions"><audio controls src={preview.url}/><button className="remix-button" onClick={()=>void invoke('voice_save',{job:preview.job}).catch(e=>setError(String(e)))}><Download size={16}/>WAV</button></div>}
  </div>
 </div>
}

export function VoiceCleanup(){
 const status=useVoices(),busy=useDesktopBusy()
 const [error,setError]=useState(''),[working,setWorking]=useState(false)
 async function remove(voice:string){
  if(!await confirm(t('删除模型？下次使用会重新下载，已保存的音色不受影响。'),{kind:'warning',okLabel:t('删除'),cancelLabel:t('取消')}))return
  setError('');setWorking(true)
  try{await voiceRequest({action:'remove',voice})}catch(e){setError(String(e))}finally{setWorking(false)}
 }
 if(!status||!Object.values(status.models).some(m=>m.bytes))return null
 return <div className="voice-cleanup"><strong>{t('音色模型')}</strong>{Object.entries(status.models).map(([id,m])=>m.bytes>0&&<button className="quiet-button" disabled={busy||working} key={id} onClick={()=>void remove(id)}><Trash2 size={14}/>{t(id==='clone'?'音色复刻':'原创音色')} · {t('释放 {0} MB',[Math.round((m.bytes-m.shared)/1e6)])}</button>)}
 {error&&<p role="alert">{uiError(error)}</p>}</div>
}
