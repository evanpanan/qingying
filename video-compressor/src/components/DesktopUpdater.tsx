import './desktop-update.css'
import InstallerCleanup from './InstallerCleanup'
import {releaseItems} from '../lib/release-notes'
import release from '../../release-notes.json'
import {useEffect,useRef,useState} from 'react'
import {check,type Update} from '@tauri-apps/plugin-updater'
import {relaunch} from '@tauri-apps/plugin-process'
import {invoke} from '@tauri-apps/api/core'
import {relocationError,relocationMessage,installFailureMessage,type UpdateLocation} from '../lib/update-location'
import {getVersion} from '@tauri-apps/api/app'
import {listen} from '@tauri-apps/api/event'
import {Download,RefreshCw,X,CheckCircle2,Trash2} from 'lucide-react'
import {desktopBusy,useDesktopBusy} from '../lib/desktop-tasks'
type Phase='idle'|'checking'|'available'|'latest'|'downloading'|'verifying'|'ready'|'installing'|'restart'|'error'|'location'|'complete'|'cleanup'
export default function DesktopUpdater({hideControls=false}:{hideControls?:boolean}){
 const [open,setOpen]=useState(false),[phase,setPhase]=useState<Phase>('idle'),[version,setVersion]=useState(''),[target,setTarget]=useState(''),[notes,setNotes]=useState(''),[date,setDate]=useState(''),[error,setError]=useState(''),[downloaded,setDownloaded]=useState(0),[total,setTotal]=useState(0)
 const [location,setLocation]=useState<UpdateLocation|null>(null)
 const downloadedReady=useRef(false)
 const dialog=useRef<HTMLElement>(null),update=useRef<Update|null>(null),lock=useRef(false),alive=useRef(true),welcoming=useRef(false),busy=useDesktopBusy()
 async function checkLocation(){const place=await invoke<UpdateLocation>('update_location');if(!place||typeof place.blocked!=='boolean')throw new Error('无法确认安装位置，请重试');setLocation(place);if(place.blocked){setError('');setPhase('location');setOpen(true);return false}return true}
 async function checkNow(manual=true){
  if(lock.current){if(manual)setOpen(true);return}
  if(manual)setOpen(true)
  lock.current=true;setPhase('checking');setError('')
  try{if(!await checkLocation())return;if(update.current&&downloadedReady.current){setPhase('ready');return}if(update.current){await update.current.close();update.current=null}const found=await check({timeout:20000,headers:{'Cache-Control':'no-cache','Pragma':'no-cache'}});if(!alive.current){await found?.close();return}if(found){update.current=found;downloadedReady.current=false;setTarget(found.version);setNotes(found.body||'功能改进与问题修复');setDate(found.date?new Date(found.date).toLocaleDateString('zh-CN'):'');setPhase('available');setOpen(true)}else setPhase(manual?'latest':'idle')}
  catch(e){if(alive.current){setError(`暂时无法检查更新，请检查网络后重试。${String(e)}`);setPhase('error')}}finally{lock.current=false}
 }
 useEffect(()=>{
  alive.current=true;void getVersion().then(async value=>{setVersion(value);if(localStorage.getItem('lightvid-seen-version')!==value){welcoming.current=true;const place=await invoke<UpdateLocation>('update_location');if(place.blocked){setLocation(place);setPhase('location');setOpen(true);return}setNotes(release.items.map((x,i)=>`${i+1}. ${x}`).join('\n'));setPhase('complete');setOpen(true)}}).catch(()=>{})
  const timer=window.setTimeout(()=>{if(welcoming.current||dialog.current)return;void checkNow(false)},5000)
  let off:(()=>void)|undefined,disposed=false
  void listen('desktop:check-update',()=>void checkNow()).then(fn=>{if(disposed)fn();else off=fn}).catch(()=>{})
  return()=>{alive.current=false;disposed=true;clearTimeout(timer);off?.();if(!lock.current){void update.current?.close();update.current=null}}
 },[])
 async function download(){
  const current=update.current;if(!current||lock.current)return
  lock.current=true;setPhase('downloading');setError('');setDownloaded(0);setTotal(0)
  try{if(!await checkLocation())return;let bytes=0;await current.download(event=>{if(event.event==='Started'){setTotal(event.data.contentLength||0);bytes=0}else if(event.event==='Progress'){bytes+=event.data.chunkLength;setDownloaded(bytes)}else if(event.event==='Finished'){setPhase('verifying')}} ,{timeout:15*60*1000});downloadedReady.current=true;setPhase('ready')}
  catch(e){setError(`下载或签名校验失败，当前版本未改动。${String(e)}`);setPhase('available')}finally{lock.current=false}
 }
 async function install(){
  if(lock.current||desktopBusy())return
  const current=update.current;if(!current)return
  lock.current=true;setError('');setPhase('installing')
  try{if(!await checkLocation())return;await current.install();try{localStorage.setItem('lightvid-update-target',current.version)}catch{};setPhase('restart');try{await relaunch()}catch(e){setError(`更新已安装，自动重启失败，请退出后重新打开轻影。${String(e)}`)}}
  catch(e){if(relocationError(e)){setError('');setPhase('location')}else{setError(installFailureMessage(e));setPhase('ready')}}finally{lock.current=false}
 }
 useEffect(()=>{if(!open)return;const previous=document.activeElement as HTMLElement|null;dialog.current?.focus();return()=>previous?.focus()},[open])
 function dismiss(){welcoming.current=false;if(phase==='complete'){try{localStorage.setItem('lightvid-seen-version',version);localStorage.removeItem('lightvid-update-target')}catch{}}setOpen(false)}
 useEffect(()=>{const check=()=>void checkNow(),cleanup=()=>{setPhase('cleanup');setOpen(true)};window.addEventListener('lightvid:check-update',check);window.addEventListener('lightvid:installer-cleanup',cleanup);return()=>{window.removeEventListener('lightvid:check-update',check);window.removeEventListener('lightvid:installer-cleanup',cleanup)}},[])
 const locked=phase==='installing',percent=total?Math.min(100,Math.floor(downloaded/total*100)):null
 return <><div className="desktop-update-controls" hidden={hideControls}><button className="desktop-update-entry" onClick={()=>void checkNow()}><RefreshCw size={13}/>{phase==='available'||phase==='ready'?`更新至 ${target}`:'检查更新'}</button><button className="quiet-button desktop-cleanup-entry" onClick={()=>{setPhase('cleanup');setOpen(true)}}><Trash2 size={12}/>清理安装包</button></div>{open&&<div className="desktop-update-backdrop"><section ref={dialog} tabIndex={-1} onKeyDown={event=>{if(event.key==='Escape'&&!locked){event.preventDefault();dismiss()}if(event.key==='Tab'){const controls=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));const first=controls[0],last=controls.at(-1);if(!first){event.preventDefault();return}if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){event.preventDefault();last?.focus()}else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===dialog.current)){event.preventDefault();first.focus()}}}} className="desktop-update-dialog" role="dialog" aria-modal="true" aria-labelledby="update-title"><button className="icon-button update-close" disabled={locked} aria-label="关闭更新窗口" onClick={()=>dismiss()}><X size={18}/></button><h2 id="update-title">{phase==='complete'?`轻影 ${version} 已就绪`:phase==='cleanup'?'清理安装包':phase==='location'?'请先完成应用安装':phase==='latest'?'已是最新版本':target?`轻影 ${target}`:'软件更新'}</h2><p className="update-current">当前版本 {version||'…'}{date?` · 新版发布于 ${date}`:''}</p><div className="update-body">{phase==='checking'&&<p role="status">正在检查新版本…</p>}{phase==='latest'&&<p><CheckCircle2 size={16}/>已检查，目前没有新版本。</p>}{(target||phase==='complete')&&<details className="update-release-details" open={phase==='available'||phase==='complete'}><summary>本次更新</summary><ol className="update-notes">{releaseItems(notes).map((item,i)=><li key={i}>{item}</li>)}</ol></details>}{phase==='complete'&&<p><CheckCircle2 size={16}/>更新完成。</p>}{(phase==='complete'||phase==='cleanup')&&<InstallerCleanup/>}{phase==='location'&&<div className="update-location-help" role="status"><p>{relocationMessage}</p><ol><li>将轻影.app 拖入“应用程序”文件夹。</li><li>退出当前从安装镜像打开的轻影。</li><li>从“应用程序”打开轻影，再检查更新。</li></ol>{location?.path&&<small>当前运行位置：{location.path}</small>}</div>}{error&&<p className="tool-error" role="alert">{error}</p>}{['downloading','verifying','installing'].includes(phase)&&<div className="update-transfer" data-phase={phase}><div className="update-transfer-heading"><span className="update-transfer-icon">{phase==='installing'?<RefreshCw size={23}/>:phase==='verifying'?<CheckCircle2 size={23}/>:<Download size={23}/>}</span><div><strong>{phase==='verifying'?'正在校验更新':phase==='installing'?'正在安装更新':'正在下载更新'}</strong><span>{phase==='downloading'?`${(downloaded/1024/1024).toFixed(1)} MB${total?` / ${(total/1024/1024).toFixed(1)} MB`:''}`:phase==='verifying'?'确认更新包完整、安全':'完成后将重新打开轻影'}</span></div>{phase==='downloading'&&percent!==null&&<b>{percent}<small>%</small></b>}</div><div className={`update-transfer-track ${phase!=='downloading'||percent===null?'indeterminate':''}`} role="progressbar" aria-label={phase==='downloading'?'更新下载进度':phase==='verifying'?'校验更新':'安装更新'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={phase==='downloading'?percent??undefined:undefined}><span style={{width:phase==='downloading'&&percent!==null?`${percent}%`:'32%'}}/></div><div className="update-transfer-steps" aria-hidden="true"><span className={phase==='downloading'?'current':'done'}>1 下载</span><i/><span className={phase==='verifying'?'current':phase==='installing'?'done':''}>2 校验</span><i/><span className={phase==='installing'?'current':''}>3 安装重启</span></div><p>{phase==='installing'?'正在安装，请勿退出轻影。':phase==='verifying'?'校验完成后，由你选择何时安装。':'下载期间可以继续使用轻影。'}</p></div>}{phase==='ready'&&<p>更新包已下载并通过签名校验。安装会重启轻影，保留你的文件和记录。</p>}{busy&&phase==='ready'&&<p role="status">有任务正在处理，请等待全部任务结束后再安装。</p>}{phase==='restart'&&<p role="status">更新已安装，请重新打开轻影。</p>}</div><div className="update-actions">{phase==='location'&&<button className="primary-button" onClick={()=>void invoke('update_open_applications').catch(e=>setError(String(e)))}>打开应用程序文件夹</button>}{phase==='available'&&<button className="primary-button" onClick={()=>void download()}><Download size={16}/>{error?'重新下载':'下载更新'}</button>}{phase==='ready'&&<button className="primary-button" disabled={busy} onClick={()=>void install()}><RefreshCw size={16}/>{error?'重试安装':'安装并重启'}</button>}{(phase==='error'||phase==='location')&&<button className="primary-button" onClick={()=>void checkNow()}>重新检查</button>}{!locked&&<button className={['complete','latest','cleanup'].includes(phase)?'primary-button update-start-button':'quiet-button'} onClick={()=>dismiss()}>{phase==='complete'?'开始使用':phase==='latest'||phase==='cleanup'?'完成':phase==='downloading'||phase==='verifying'?'后台下载':'稍后'}</button>}</div></section></div>}</>
}
