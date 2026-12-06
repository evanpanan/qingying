export const USAGE_PREFERENCE_KEY='lightvid-anonymous-statistics'

type AnalyticsConfig={token:string;host:string}
type ConfigResponse=Pick<Response,'ok'|'json'>&Partial<Pick<Response,'status'>>
type ConfigResult={retryable:true}|{retryable:false;config:AnalyticsConfig|null}
const allowedHosts=new Set(['https://us.i.posthog.com','https://eu.i.posthog.com'])

export function createAnalyticsGate(allowed:()=>boolean,load:()=>Promise<ConfigResponse>,now=()=>performance.now()){
 let configuration:Promise<AnalyticsConfig|null>|undefined
 let failures=0,nextRetryAt=0
 async function readConfiguration():Promise<ConfigResult>{
  try{
   const response=await load()
   if(!response.ok){
    const status=response.status
    return status===undefined||status===0||status===408||status===425||status===429||status>=500
     ?{retryable:true}:{retryable:false,config:null}
   }
   const value=await response.json()
   if(value?.enabled!==true||typeof value.token!=='string'||!/^phc_[A-Za-z0-9_-]+$/.test(value.token)||!allowedHosts.has(value.host))return {retryable:false,config:null}
   return {retryable:false,config:{token:value.token,host:value.host}}
  }catch{return {retryable:true}}
 }
 return {async ready(){
  if(!allowed())return null
  if(!configuration){
   if(now()<nextRetryAt)return null
   configuration=readConfiguration().then(result=>{
    if(!result.retryable)return result.config
    // No timer or event queue: only a later operation may retry after cooldown.
    // Clear failed promises, but retain successful config and explicit opt-outs.
    nextRetryAt=now()+Math.min(300_000,30_000*2**Math.min(failures++,4))
    configuration=undefined
    return null
   })
  }
  const config=await configuration
  return allowed()?config:null
 }}
}
