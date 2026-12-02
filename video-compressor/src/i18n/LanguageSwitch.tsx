import {setLocale,t,locales} from './core'
import {useLocale} from './use-locale'
export default function LanguageSwitch(){const locale=useLocale();return <div className="language-switch" role="group" aria-label={t('语言')}>{locales.map((language,index)=><span key={language}>{index>0&&<span aria-hidden="true"> / </span>}<button type="button" lang={language} aria-pressed={locale===language} onClick={()=>setLocale(language)}>{{zh:'中文',en:'EN',ja:'日本語'}[language]}</button></span>)}</div>}
