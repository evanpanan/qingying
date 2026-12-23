import {useEffect,useState} from 'react'
import {invoke} from '@tauri-apps/api/core'
import {listen} from '@tauri-apps/api/event'
import {isTauri} from './env'

export type VoicePack='clone'|'design'
export type VoiceStatus={models:Record<VoicePack,{bytes:number;shared:number;remaining:number}>;samples:{id:string;label:string}[]}
export const voicePresets={warm:'温柔女声',deep:'沉稳男声',documentary:'纪录片旁白'}
export const voicePack=(id:string):VoicePack=>Object.hasOwn(voicePresets,id)?'design':'clone'
export const languageKey=(id:string)=>'language:'+id
export const voicesChanged=()=>window.dispatchEvent(new Event('lightvid:voices'))
export const discardVoice=(job:string)=>invoke('repair_discard',{job}).catch(()=>{})

export async function voiceRequest<T>(request:Record<string,unknown>,signal?:AbortSignal,progress?:(text:string)=>void){
 const job=await invoke<string>('repair_begin')
 const stop=()=>void invoke('repair_cancel',{job}).catch(()=>{})
 let retain=false,off:(()=>void)|undefined
 try{
  if(progress)off=await listen<{job:string;text:string}>('repair-progress',event=>{
   if(job===event.payload.job)progress(event.payload.text)
  })
  signal?.throwIfAborted()
  signal?.addEventListener('abort',stop,{once:true})
  const data=await invoke<T>('voice_request',{request,job})
  signal?.throwIfAborted()
  retain=request.action==='generate'
  return {job,data}
 }finally{
  signal?.removeEventListener('abort',stop);off?.()
  if(!retain)await discardVoice(job)
  if(request.action!=='status')voicesChanged()
 }
}
export function useVoices(enabled=true){
 const [status,setStatus]=useState<VoiceStatus>()
 useEffect(()=>{
  if(!isTauri()||!enabled)return
  let current=0
  const refresh=()=>{
   const id=++current
   void voiceRequest<VoiceStatus>({action:'status'}).then(({data})=>{if(id===current&&data?.models)setStatus(data)}).catch(()=>{})
  }
  refresh();window.addEventListener('lightvid:voices',refresh)
  return()=>{current++;window.removeEventListener('lightvid:voices',refresh)}
 },[enabled])
 return status
}
