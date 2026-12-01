import english from './en.json'
export type Locale='zh'|'en'
const translations:Record<string,string>=english
const listeners=new Set<()=>void>()
export function preferredEntryLocale(path:string,saved:string|null,languages:readonly string[],native=false):Locale{
 if(!native&&/^\/en(?:\/|$)/.test(path))return 'en'
 // Explicit translated URLs remain shareable. Detect only the unprefixed home entry.
 if(!native&&path!=='/'&&path!=='')return 'zh'
 if(saved==='zh'||saved==='en')return saved
 return (languages[0]||'zh').toLowerCase().startsWith('zh')?'zh':'en'
}
function initialLocale():Locale{
 if(typeof window==='undefined')return 'zh'
 let saved:string|null=null;try{saved=localStorage.getItem('lightvid-language')}catch{}
 const native='__TAURI_INTERNALS__' in window||'__TAURI__' in window
 // Web language is fixed by its URL. First-visit negotiation happens before HTML is served.
 const value=native?preferredEntryLocale(location.pathname,saved,navigator.languages?.length?navigator.languages:[navigator.language],true):(/^\/en(?:\/|$)/.test(location.pathname)?'en':'zh')
 return value
}
let locale:Locale=initialLocale()
export const getLocale=()=>locale
export const subscribeLocale=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}}
export function setRenderLocale(value:Locale){locale=value}
export function basePath(path:string){return (path.replace(/^\/en(?=\/|$)/,'').replace(/\/+$/,'')||'/')}
export function localizedPath(path:string,language:Locale=locale):string{if(!path.startsWith('/')||path.startsWith('//')||/^\/(?:api|assets|downloads)\//.test(path)||/\.[a-z0-9]+(?:[?#]|$)/i.test(path))return path;const [pathname,...suffix]=path.split(/(?=[?#])/);const base=basePath(pathname);return (language==='en'?'/en'+(base==='/'?'':base):base)+suffix.join('')}
export function setLocale(value:Locale){
 if(typeof window!=='undefined'){try{localStorage.setItem('lightvid-language',value)}catch{}}
 if(typeof document!=='undefined'&&!('__TAURI_INTERNALS__' in window)&&!('__TAURI__' in window)){try{document.cookie=`lightvid-language=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol==='https:'?'; Secure':''}`}catch{}}
 if(value===locale)return
 locale=value
 if(typeof document!=='undefined'){document.documentElement.lang=value==='en'?'en':'zh-CN';try{localStorage.setItem('lightvid-language',value)}catch{}
  if(!('__TAURI_INTERNALS__' in window)&&!('__TAURI__' in window)){history.pushState(null,'',localizedPath(location.pathname,value)+location.search+location.hash);window.dispatchEvent(new PopStateEvent('popstate'))}
 }
 listeners.forEach(fn=>fn())
}
export function syncLocaleFromPath(){if(typeof window==='undefined'||'__TAURI_INTERNALS__' in window||'__TAURI__' in window)return;const value=/^\/en(?:\/|$)/.test(location.pathname)?'en':'zh';if(value!==locale){locale=value;listeners.forEach(fn=>fn())}}
const patterns=Object.entries(translations).filter(([key])=>/\{\d+\}/.test(key)).sort(([a],[b])=>b.replace(/\{\d+\}/g,'').length-a.replace(/\{\d+\}/g,'').length).map(([key,value])=>({regex:new RegExp('^'+key.split(/(\{\d+\})/).map(part=>/^\{\d+\}$/.test(part)?'(.*?)':part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('')+'$'),value}))
export function t(value:string,params:unknown[]=[]):string{
 if(locale==='zh')return value.replace(/\{(\d+)\}/g,(_,i)=>String(params[Number(i)]??''))
 let translated=translations[value]
 if(!translated){for(const pattern of patterns){const match=pattern.regex.exec(value);if(match){translated=pattern.value.replace(/\{(\d+)\}/g,(_,i)=>match[Number(i)+1]||'');break}}}
 return (translated??value).replace(/\{(\d+)\}/g,(_,i)=>String(params[Number(i)]??''))
}
export function uiMessage(value:unknown):string{
 const text=typeof value==='string'?value:String(value??'');const translated=t(text)
 if(locale!=='en'||!/[\u3400-\u9fff]/.test(translated))return translated
 if(/macOS|Apple Silicon/.test(text)&&/需要|支持|不可用/.test(text))return 'This feature requires macOS 26 and supported Apple Silicon hardware.'
 if(/权限|授权/.test(text))return 'Permission is required. Please allow access and try again.'
 if(/下载.*失败|网络|连接|超时|Load failed|fetch/i.test(text))return 'Connection or download failed. Check your connection and try again.'
 if(/失败|错误|异常|无法|不可用|未生成/.test(text))return 'This operation could not be completed. Check the input and try again.'
 if(/模型.*下载|下载.*模型/.test(text))return 'Downloading the model…'
 if(/识别|转录/.test(text))return 'Recognizing speech…'
 if(/配音|字幕|翻译/.test(text))return 'Preparing subtitles and voice…'
 if(/读取|导入/.test(text))return 'Reading media…'
 if(/完成|已保存/.test(text))return 'Done. Your result is ready.'
 if(/停止|取消/.test(text))return 'Stopped'
 return 'Processing…'
}
export function uiLabel(value:import('react').ReactNode):import('react').ReactNode{return typeof value==='string'?t(value):value}
export function uiError(value:unknown):string{
 const text=typeof value==='string'?value:String(value??''),translated=t(text)
 if(locale!=='en'||!/[\u3400-\u9fff]/.test(translated))return translated
 if(/人声|语音|音轨/.test(text)&&/未|没有|找不到/.test(text))return 'No usable speech or audio was found. Check that the video contains clear speech.'
 if(/权限|授权|网络|连接|超时|macOS|Apple Silicon/.test(text))return uiMessage(text)
 return 'This operation could not be completed. Check the input and try again.'
}
