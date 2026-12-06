import {Globe} from 'lucide-react'
import Select from '../components/Select'
import {setLocale,t,locales,type Locale} from './core'
import {useLocale} from './use-locale'
const names={zh:'中文',en:'English',ja:'日本語'}
export default function LanguageSwitch(){
 const locale=useLocale()
 return <div className="language-switch language-switch-icon" title={t('语言')+' · '+names[locale]}><Globe size={18} aria-hidden="true"/><Select className="language-select" aria-label={t('语言')+' · '+names[locale]} value={locale} onChange={event=>setLocale(event.target.value as Locale)}>{locales.map(language=><option key={language} value={language}><span lang={language}>{names[language]}</span></option>)}</Select></div>
}
