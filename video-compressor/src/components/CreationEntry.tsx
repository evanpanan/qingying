import {Languages,Scissors,Sparkles,ArrowRight} from 'lucide-react'
import {t} from '../i18n/core'
import {openCreation,type RemixSource} from '../lib/creation-entry'
import {useDesktopBusy} from '../lib/desktop-tasks'
import './auto-remix.css'
export default function CreationEntry({source}:{source?:RemixSource}){
 const busy=useDesktopBusy()
 return source?<section className="remix-entry" aria-label={t('AI 创作')}><h4><Sparkles size={14}/>{t('AI 创作')}</h4><div className="remix-entry-cards">
  <button className="remix-action-card" disabled={busy} onClick={()=>openCreation(source,'language')}><span className="remix-action-icon"><Languages size={20}/></span><span><strong>{t('视频翻译')}</strong><small>{t('英文配音与字幕')}</small></span><ArrowRight size={16}/></button>
  <button className="remix-action-card" disabled={busy} onClick={()=>openCreation(source,'clip')}><span className="remix-action-icon"><Scissors size={20}/></span><span><strong>{t('智能切片')}</strong><small>{t('自动选段，生成短片')}</small></span><ArrowRight size={16}/></button>
 </div></section>:<button className="remix-button remix-entry-button" disabled={busy} onClick={()=>openCreation()}><Sparkles size={16}/>{t('AI 创作')}<ArrowRight size={15}/></button>
}
