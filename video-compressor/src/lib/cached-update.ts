import {Channel,invoke} from '@tauri-apps/api/core'
import type {DownloadEvent,Update} from '@tauri-apps/plugin-updater'
export type UpdateTransferEvent=DownloadEvent|{event:'Verifying'}
export interface UpdateHandle {
 version:string;body?:string;date?:string
 download(handler:(event:UpdateTransferEvent)=>void,options?:unknown):Promise<void>
 install():Promise<void>
 close():Promise<void>
}
function handle(raw:Record<string,unknown>):UpdateHandle {
 if(typeof raw.version!=='string')throw Error('更新记录异常')
 return {version:raw.version,body:typeof raw.notes==='string'?raw.notes:undefined,date:typeof raw.pub_date==='string'?raw.pub_date:undefined,
  async download(handler){const channel=new Channel<UpdateTransferEvent>();channel.onmessage=handler;await invoke('update_fetch',{manifest:raw,onEvent:channel})},
  async install(){await invoke('update_install_cached',{manifest:raw})},
  async close(){},
 }
}
export async function wrapUpdate(update:Update):Promise<UpdateHandle>{
 const result=handle(update.rawJson as Record<string,unknown>);result.body=update.body;result.date=update.date;await update.close();return result
}
export async function cachedUpdate():Promise<UpdateHandle|null>{
 const raw=await invoke<Record<string,unknown>|null>('update_cached');return raw?handle(raw):null
}
export async function stopUpdateDownload(){await invoke('update_fetch_cancel')}
