import {lazy,Suspense,useEffect} from 'react'
import {languageTag} from './i18n/core'
import {useLocale} from './i18n/use-locale'
import {isTauri} from './lib/env'
import {initProductAnalytics} from './lib/product-analytics'
import WebApp from './WebApp'
const DesktopApp=lazy(()=>import('./components/DesktopApp'))
export default function App({initialPath}:{initialPath?:string}={}) {
 const locale=useLocale()
 useEffect(()=>{document.documentElement.lang=languageTag(locale);if(isTauri())void import('@tauri-apps/api/core').then(({invoke})=>invoke('set_ui_language',{language:locale})).catch(()=>{})},[locale])
 useEffect(()=>{void initProductAnalytics()},[])
 return isTauri()?<Suspense fallback={null}><DesktopApp/></Suspense>:<WebApp initialPath={initialPath}/>
}
