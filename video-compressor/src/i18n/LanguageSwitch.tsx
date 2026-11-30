import {setLocale} from './core'
import {useLocale} from './use-locale'
export default function LanguageSwitch(){const locale=useLocale();return <div className="language-switch" role="group" aria-label={locale==='en'?'Interface language':'界面语言'}><button type="button" aria-pressed={locale==='zh'} onClick={()=>setLocale('zh')}>中文</button><span aria-hidden="true">/</span><button type="button" aria-pressed={locale==='en'} onClick={()=>setLocale('en')}>EN</button></div>}
