import release from '../../release-notes.json'
import {isTauri} from './env'
import {createUsageRecorder,featureNames,type Feature,type UsageEvent} from './usage-events'
import {createAnalyticsGate, USAGE_PREFERENCE_KEY} from './analytics-policy'
let session=''
let sessionPreference: boolean|undefined
export function usageEnabled(){
 if(sessionPreference!==undefined)return sessionPreference
 try{return localStorage.getItem(USAGE_PREFERENCE_KEY)!=='off'}catch{return false}
}
export function setUsageEnabled(enabled:boolean){
 try{localStorage.setItem(USAGE_PREFERENCE_KEY,enabled?'on':'off');sessionPreference=undefined}catch{sessionPreference=enabled}
 window.dispatchEvent(new Event('lightvid:usage-preference'))
}
const allowed=()=>typeof window!=='undefined'&&import.meta.env?.PROD&&(isTauri()||['www.lightvid.app','lightvid.app'].includes(location.hostname))&&usageEnabled()
const analytics=createAnalyticsGate(allowed,()=>fetch('https://www.lightvid.app/api/analytics-config',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)}))
export async function initProductAnalytics(){await analytics.ready()}
async function send(event:string,details:{feature?:Feature;outcome?:string;duration_ms?:number;format?:'pkg'|'dmg'|'exe'|'msi'}={}){
 const timestamp=new Date().toISOString()
 const activeConfig=await analytics.ready()
 if(!activeConfig||!allowed())return
 const native=isTauri();if(!native&&!['www.lightvid.app','lightvid.app'].includes(location.hostname))return
 session||=crypto.randomUUID()
 const properties:Record<string,string|number|boolean|null>={$process_person_profile:false,$geoip_disable:true,$ip:null,source:native?'桌面版':'网页版',app_version:release.version}
 if(details.feature)properties.feature=featureNames[details.feature]
 if(details.outcome)properties.outcome=({success:'成功',failed:'失败',cancelled:'取消'} as Record<string,string>)[details.outcome]||'未知'
 if(details.duration_ms!==undefined)properties.duration_ms=details.duration_ms
 if(details.format)properties.format=details.format
 // Fixed fields only. Never pass URLs, titles, file names, transcript text or errors.
 try{void fetch(activeConfig.host+'/i/v0/e/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({api_key:activeConfig.token,distinct_id:session,event,properties,timestamp}),keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)}).catch(()=>{})}catch{}
}
export const beginFeature=createUsageRecorder((value:UsageEvent)=>send(value.event,value))
export async function measureFeature<T>(feature:Feature,work:()=>Promise<T>,signal?:AbortSignal):Promise<T>{const finish=beginFeature(feature);try{const result=await work();finish(signal?.aborted?'cancelled':'success');return result}catch(error){finish(signal?.aborted||error instanceof Error&&error.name==='AbortError'?'cancelled':'failed');throw error}}
export function observeDesktopDownloadClicks(){
 const clicked=(event:MouseEvent)=>{
  if(!event.isTrusted)return
  const link=(event.target as Element).closest?.('a[href]') as HTMLAnchorElement|null
  if(!link)return
  const url=new URL(link.href)
  if(url.origin!=='https://github.com')return
  const match=/^\/evanpanan\/qingying\/releases\/download\/v(\d+\.\d+\.\d+)\/(?:LightVid_\1_aarch64\.pkg|_\1_aarch64\.dmg|LightVid_\1_x64-setup\.exe|LightVid_\1_x64\.msi)$/.exec(url.pathname)
  if(match)send('桌面版下载点击',{format:url.pathname.endsWith('.pkg')?'pkg':url.pathname.endsWith('.dmg')?'dmg':url.pathname.endsWith('.exe')?'exe':'msi'})
 }
 document.addEventListener('click',clicked);return()=>document.removeEventListener('click',clicked)
}
