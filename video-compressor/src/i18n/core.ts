import english from './en.json'
import japanese from './ja.json'
export const locales=['zh','en','ja'] as const
export type Locale=typeof locales[number]
const dictionaries:Record<Exclude<Locale,'zh'>,Record<string,string>>={en:english,ja:japanese}
export const languageTag=(value:Locale)=>value==='zh'?'zh-CN':value
export const ogLocale=(value:Locale)=>({zh:'zh_CN',en:'en_US',ja:'ja_JP'})[value]
export const localeFromPath=(path:string):Locale=>/^\/ja(?:\/|$)/.test(path)?'ja':/^\/en(?:\/|$)/.test(path)?'en':'zh'
const listeners=new Set<()=>void>()
export function preferredEntryLocale(path:string,saved:string|null,languages:readonly string[],native=false):Locale{
 if(!native&&localeFromPath(path)!=='zh')return localeFromPath(path)
 // Explicit translated URLs remain shareable. Detect only the unprefixed home entry.
 if(!native&&path!=='/'&&path!=='')return 'zh'
 if(saved==='zh'||saved==='en'||saved==='ja')return saved
 const first=(languages[0]||'zh').toLowerCase();return first.startsWith('zh')?'zh':first.startsWith('ja')?'ja':'en'
}
function initialLocale():Locale{
 if(typeof window==='undefined')return 'zh'
 let saved:string|null=null;try{saved=localStorage.getItem('lightvid-language')}catch{}
 const native='__TAURI_INTERNALS__' in window||'__TAURI__' in window
 // Web language is fixed by its URL. First-visit negotiation happens before HTML is served.
 const value=native?preferredEntryLocale(location.pathname,saved,navigator.languages?.length?navigator.languages:[navigator.language],true):localeFromPath(location.pathname)
 return value
}
let locale:Locale=initialLocale()
export const getLocale=()=>locale
export const subscribeLocale=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}}
export function setRenderLocale(value:Locale){locale=value}
export function basePath(path:string){return (path.replace(/^\/(?:en|ja)(?=\/|$)/,'').replace(/\/+$/,'')||'/')}
export function localizedPath(path:string,language:Locale=locale):string{if(!path.startsWith('/')||path.startsWith('//')||/^\/(?:api|assets|downloads)\//.test(path)||/\.[a-z0-9]+(?:[?#]|$)/i.test(path))return path;const [pathname,...suffix]=path.split(/(?=[?#])/);const base=basePath(pathname);return (language!=='zh'?'/'+language+(base==='/'?'':base):base)+suffix.join('')}
export function setLocale(value:Locale){
 if(typeof window!=='undefined'){try{localStorage.setItem('lightvid-language',value)}catch{}}
 if(typeof document!=='undefined'&&!('__TAURI_INTERNALS__' in window)&&!('__TAURI__' in window)){try{document.cookie=`lightvid-language=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol==='https:'?'; Secure':''}`}catch{}}
 if(value===locale)return
 locale=value
 if(typeof document!=='undefined'){document.documentElement.lang=languageTag(value);try{localStorage.setItem('lightvid-language',value)}catch{}
  if(!('__TAURI_INTERNALS__' in window)&&!('__TAURI__' in window)){history.pushState(null,'',localizedPath(location.pathname,value)+location.search+location.hash);window.dispatchEvent(new PopStateEvent('popstate'))}
 }
 listeners.forEach(fn=>fn())
}
export function syncLocaleFromPath(){if(typeof window==='undefined'||'__TAURI_INTERNALS__' in window||'__TAURI__' in window)return;const value=localeFromPath(location.pathname);if(value!==locale){locale=value;listeners.forEach(fn=>fn())}}
const makePatterns=(translations:Record<string,string>)=>Object.entries(translations).filter(([key])=>/\{\d+\}/.test(key)).sort(([a],[b])=>b.replace(/\{\d+\}/g,'').length-a.replace(/\{\d+\}/g,'').length).map(([key,value])=>({regex:new RegExp('^'+key.split(/(\{\d+\})/).map(part=>/^\{\d+\}$/.test(part)?'(.*?)':part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('')+'$'),value}))
const patterns={en:makePatterns(english),ja:makePatterns(japanese)}
export function t(value:string,params:unknown[]=[]):string{
 if(locale==='zh')return value.replace(/\{(\d+)\}/g,(_,i)=>String(params[Number(i)]??''))
 let translated=dictionaries[locale][value]
 if(!translated){for(const pattern of patterns[locale]){const match=pattern.regex.exec(value);if(match){translated=pattern.value.replace(/\{(\d+)\}/g,(_,i)=>match[Number(i)+1]||'');break}}}
 return (translated??value).replace(/\{(\d+)\}/g,(_,i)=>String(params[Number(i)]??''))
}
const fallbackKeys=new Map(Object.entries(english).map(([key,value])=>[value,key]))
function fallback(message:string){if(locale!=='ja')return message;const key=fallbackKeys.get(message);return key?(japanese as Record<string,string>)[key]:({
 'This feature requires macOS 26 and supported Apple Silicon hardware.':'macOS 26の対応Apple Silicon端末が必要です。',
 'Permission is required. Please allow access and try again.':'アクセスを許可して再試行してください。',
 'Connection or download failed. Check your connection and try again.':'接続またはダウンロードに失敗しました。ネットワークを確認して再試行してください。',
 'This operation could not be completed. Check the input and try again.':'処理できません。入力を確認して再試行してください。',
 'Downloading the model…':'モデルをダウンロード中…',
 'Recognizing speech…':'音声を認識中…',
 'Preparing subtitles and voice…':'字幕と音声を準備中…',
 'Reading media…':'メディアを読み込み中…',
 'Done. Your result is ready.':'完了しました。結果を保存できます。',
 'Stopped':'停止済み',
 'Processing…':'処理中…',
 'No usable speech or audio was found. Check that the video contains clear speech.':'利用可能な音声がありません。動画に明瞭な発話があるか確認してください。'
 } as Record<string,string>)[message]??'処理できません。再試行してください。'}
export function uiMessage(value:unknown):string{
 const text=typeof value==='string'?value:String(value??'');const translated=t(text)
 if(locale==='zh'||(locale==='ja'&&Object.hasOwn(japanese,text))||!/[\u3400-\u9fff]/.test(translated))return translated
 if(/macOS|Apple Silicon/.test(text)&&/需要|支持|不可用/.test(text))return fallback("This feature requires macOS 26 and supported Apple Silicon hardware.")
 if(/权限|授权/.test(text))return fallback("Permission is required. Please allow access and try again.")
 if(/下载.*失败|网络|连接|超时|Load failed|fetch/i.test(text))return fallback("Connection or download failed. Check your connection and try again.")
 if(/失败|错误|异常|无法|不可用|未生成/.test(text))return fallback("This operation could not be completed. Check the input and try again.")
 if(/模型.*下载|下载.*模型/.test(text))return fallback("Downloading the model\u2026")
 if(/识别|转录/.test(text))return fallback("Recognizing speech\u2026")
 if(/配音|字幕|翻译/.test(text))return fallback("Preparing subtitles and voice\u2026")
 if(/读取|导入/.test(text))return fallback("Reading media\u2026")
 if(/完成|已保存/.test(text))return fallback("Done. Your result is ready.")
 if(/停止|取消/.test(text))return fallback("Stopped")
 return fallback("Processing\u2026")
}
export function uiLabel(value:import('react').ReactNode):import('react').ReactNode{return typeof value==='string'?t(value):value}
export function uiError(value:unknown):string{
 const text=typeof value==='string'?value:String(value??''),translated=t(text)
 if(locale==='zh'||(locale==='ja'&&Object.hasOwn(japanese,text))||!/[\u3400-\u9fff]/.test(translated))return translated
 if(/人声|语音|音轨/.test(text)&&/未|没有|找不到/.test(text))return fallback("No usable speech or audio was found. Check that the video contains clear speech.")
 if(/权限|授权|网络|连接|超时|macOS|Apple Silicon/.test(text))return uiMessage(text)
 return fallback("This operation could not be completed. Check the input and try again.")
}
