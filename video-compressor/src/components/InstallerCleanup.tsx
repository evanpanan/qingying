import { useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { confirm } from '@tauri-apps/plugin-dialog'
import { FileVideo, Package, Search, FolderOpen, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { t, uiError, getLocale, languageTag } from '../i18n/core'
import { useDesktopBusy } from '../lib/desktop-tasks'
import { formatBytes } from '../lib/compress'
import {VoiceCleanup} from './VoiceStudio'
import './file-management.css'
type Kind = 'installer' | 'download' | 'processed' | 'export' | 'imported'
type Item = { id: string; name: string; path: string; kind: Kind; size: number; modified: number }
const labels: Record<Kind,string> = { installer:'安装包',download:'已下载文件',processed:'处理结果',export:'另存文件',imported:'已添加文件' }
export default function InstallerCleanup({ installersOnly=false }: { installersOnly?:boolean }) {
  const [items,setItems]=useState<Item[]>([]),[selected,setSelected]=useState<Set<string>>(new Set()),[filter,setFilter]=useState<Kind|'all'>('all'),[query,setQuery]=useState(''),[loading,setLoading]=useState(true),[working,setWorking]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
  const busy=useDesktopBusy(),locked=useRef(false),generation=useRef<object>({})
  async function refresh(){const id={};generation.current=id;try{const data=await invoke<{items:Item[];warnings:string[]}>('managed_files');if(id!==generation.current)return;setItems(data.items);setSelected(new Set());setError(data.warnings.join('\n'))}catch(e){if(id===generation.current)setError(String(e))}finally{if(id===generation.current)setLoading(false)}}
  useEffect(()=>{
    const id={};generation.current=id
    void invoke<{items:Item[];warnings:string[]}>('managed_files').then(data=>{if(generation.current===id){setItems(data.items);setError(data.warnings.join('\n'))}}).catch(e=>{if(generation.current===id)setError(String(e))}).finally(()=>{if(generation.current===id)setLoading(false)})
    return()=>{generation.current={}}
  },[])
  const available=items.filter(x=>!installersOnly||x.kind==='installer'), visible=available.filter(x=>(filter==='all'||x.kind===filter)&&`${x.name} ${x.path}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())),chosen=available.filter(x=>selected.has(x.id)),total=available.reduce((n,x)=>n+x.size,0),bytes=chosen.reduce((n,x)=>n+x.size,0),disabled=loading||working
  function toggle(item:Item){setSelected(prev=>{const next=new Set(prev);if(next.has(item.id))next.delete(item.id);else if(next.size<100)next.add(item.id);return next})}
  function selectVisible(checked:boolean){setSelected(prev=>{const next=new Set(prev);for(const item of visible){if(checked&&next.size<100)next.add(item.id);else if(!checked)next.delete(item.id)}return next})}
  async function remove(){if(locked.current||busy||!chosen.length)return;locked.current=true;setError('');setMessage('');try{if(!await confirm(t('将选中的 {0} 个文件移到废纸篓？共 {1}。',[chosen.length,formatBytes(bytes)])+'\n'+t('可在废纸篓中恢复。'),{title:t('移到废纸篓'),kind:'warning',okLabel:t('移到废纸篓'),cancelLabel:t('取消')}))return;setWorking(true);const result=await invoke<{removed:string[];errors:string[]}>('managed_trash',{ids:chosen.map(x=>x.id)});setItems(prev=>prev.filter(x=>!result.removed.includes(x.id)));setSelected(prev=>new Set([...prev].filter(id=>!result.removed.includes(id))));setMessage(t('已将 {0} 个文件移到废纸篓',[result.removed.length]));setError(result.errors.join('\n'));window.dispatchEvent(new Event('lightvid:storage-change'))}catch(e){setError(String(e))}finally{locked.current=false;setWorking(false)}}
  async function add(){if(locked.current)return;locked.current=true;setWorking(true);try{await invoke('managed_import');await refresh()}catch(e){setError(String(e))}finally{locked.current=false;setWorking(false)}}
  return <section className="file-management" aria-label={t('文件清理')}>
    <div className="file-management-toolbar"><strong>{t('{0} 个文件 · {1}',[available.length,formatBytes(total)])}</strong><div>{!installersOnly&&<button className="quiet-button" disabled={disabled} onClick={()=>void add()}><Plus size={15}/>{t('添加旧文件')}</button>}<button className="quiet-button" disabled={disabled} onClick={()=>{setLoading(true);void refresh()}} aria-label={t('刷新文件列表')}><RefreshCw size={15}/>{t('刷新')}</button></div></div>
    {!installersOnly&&<><div className="file-management-filters" role="group" aria-label={t('文件类型')}>{(['all',...Object.keys(labels)] as (Kind|'all')[]).map(kind=><button key={kind} disabled={disabled} aria-pressed={filter===kind} onClick={()=>setFilter(kind)}>{t(kind==='all'?'全部':labels[kind])}</button>)}</div><div className="file-management-search"><Search size={16} aria-hidden="true"/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('搜索文件名或位置')} aria-label={t('搜索文件名或位置')}/></div></>}
    {!installersOnly&&<VoiceCleanup/>}
    <div className="file-management-list" aria-busy={loading}>{loading?<p role="status">{t('正在读取文件…')}</p>:visible.length?<><label className="file-management-select-all"><input type="checkbox" disabled={disabled} checked={visible.length>0&&visible.every(x=>selected.has(x.id))} onChange={e=>selectVisible(e.target.checked)}/>{t('选择当前列表（最多 100 个）')}</label><ul>{visible.map(item=><li key={item.id} data-selected={selected.has(item.id)}><label><input type="checkbox" checked={selected.has(item.id)} disabled={disabled||!selected.has(item.id)&&selected.size>=100} onChange={()=>toggle(item)}/><span className="file-management-file-icon" aria-hidden="true">{item.kind==='installer'?<Package size={20}/>:<FileVideo size={20}/>}</span><span className="file-management-file-info"><strong title={item.name}>{item.name}</strong><small title={item.path}>{item.path.slice(0,item.path.lastIndexOf('/'))}</small><small>{t(labels[item.kind]||'已添加文件')} · {new Date(item.modified*1000).toLocaleDateString(languageTag(getLocale()))}</small></span></label><span className="file-management-size">{formatBytes(item.size)}</span><button className="quiet-button file-management-reveal" title={t('所在文件夹')} disabled={disabled} aria-label={t('查看文件位置：{0}',[item.name])} onClick={()=>{void invoke('managed_reveal',{id:item.id}).catch(e=>setError(String(e)))}}><FolderOpen size={17}/></button></li>)}</ul></>:<p>{t('没有匹配的文件')}</p>}</div>
    {!installersOnly&&<p className="file-management-note">{t('只列出轻影下载、生成或手动添加的文件。')}</p>}
    <footer><span>{t('已选 {0} 个 · {1}',[chosen.length,formatBytes(bytes)])}</span>{chosen.length>0&&<button className="quiet-button" disabled={disabled} onClick={()=>setSelected(new Set())}>{t('取消选择')}</button>}<button className="quiet-button file-management-trash" disabled={disabled||busy||!chosen.length} onClick={()=>void remove()}><Trash2 size={15}/>{working?t('正在清理…'):t('移到废纸篓')}</button></footer>{busy&&<p role="status">{t('任务结束后可清理文件')}</p>}{message&&<p role="status">{message}</p>}{error&&<p className="tool-error" role="alert">{uiError(error)}</p>}
  </section>
}
