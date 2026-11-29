import config from '../config/product-analytics.json'
import release from '../../release-notes.json'
import {isTauri} from './env'
import {createUsageRecorder,featureNames,type Feature,type UsageEvent} from './usage-events'
const KEY='lightvid-anonymous-statistics'
let session=''
let activeConfig={...config},configuration:Promise<void>|undefined
export function initProductAnalytics(){
 if(typeof window==='undefined'||!import.meta.env?.PROD||!usageEnabled()||(!isTauri()&&!['www.lightvid.app','lightvid.app'].includes(location.hostname)))return Promise.resolve()
 configuration??=fetch('https://www.lightvid.app/api/analytics-config',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(4000)}).then(async response=>{if(!response.ok)return;const value=await response.json();if(value.enabled&&/^phc_[A-Za-z0-9_-]+$/.test(value.token)&&['https://us.i.posthog.com','https://eu.i.posthog.com'].includes(value.host))activeConfig={token:value.token,host:value.host};else activeConfig={token:'',host:config.host}}).catch(()=>{})
 return configuration
}
export function usageEnabled(){try{return localStorage.getItem(KEY)!=='off'}catch{return true}}
export function setUsageEnabled(enabled:boolean){try{localStorage.setItem(KEY,enabled?'on':'off')}catch{};window.dispatchEvent(new Event('lightvid:usage-preference'))}
async function send(event:string,details:{feature?:Feature;outcome?:string;duration_ms?:number;format?:'pkg'|'dmg'}={}){
 if(typeof window==='undefined'||!import.meta.env?.PROD||!usageEnabled())return
 const timestamp=new Date().toISOString();await initProductAnalytics()
 if(!usageEnabled()||!/^phc_[A-Za-z0-9_-]+$/.test(activeConfig.token))return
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
 const clicked=(event:MouseEvent)=>{if(!event.isTrusted)return;const link=(event.target as Element).closest?.('a[href]');if(!link)return;const url=new URL((link as HTMLAnchorElement).href);if(url.hostname!=='github.com'||!/^\/evanpanan\/qingying\/releases\/download\/v\d+\.\d+\.\d+\/(?:LightVid_\d+\.\d+\.\d+_aarch64\.pkg|_\d+\.\d+\.\d+_aarch64\.dmg)$/.test(url.pathname))return;send('桌面版下载点击',{format:url.pathname.endsWith('.pkg')?'pkg':'dmg'})}
 document.addEventListener('click',clicked);return()=>document.removeEventListener('click',clicked)
}
