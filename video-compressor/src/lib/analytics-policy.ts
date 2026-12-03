export const USAGE_PREFERENCE_KEY='lightvid-anonymous-statistics'

type AnalyticsConfig={token:string;host:string}
const allowedHosts=new Set(['https://us.i.posthog.com','https://eu.i.posthog.com'])

export function createAnalyticsGate(allowed:()=>boolean,load:()=>Promise<Pick<Response,'ok'|'json'>>){
 let configuration:Promise<AnalyticsConfig|null>|undefined
 async function readConfiguration():Promise<AnalyticsConfig|null>{
  try{
   const response=await load()
   if(!response.ok)return null
   const value=await response.json()
   if(value?.enabled!==true||typeof value.token!=='string'||!/^phc_[A-Za-z0-9_-]+$/.test(value.token)||!allowedHosts.has(value.host))return null
   return {token:value.token,host:value.host}
  }catch{return null}
 }
 return {async ready(){
  if(!allowed())return null
  configuration??=readConfiguration()
  const config=await configuration
  return allowed()?config:null
 }}
}
