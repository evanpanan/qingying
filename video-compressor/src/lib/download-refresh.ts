import type {DownloadInput} from './download-queue'
import type {DownloadData} from './media'

/** Refresh an expired signed URL once, without silently changing the chosen format. */
export async function downloadWithRefresh<T>(input:DownloadInput,signal:AbortSignal,transfer:(url:string)=>Promise<T>,refresh:()=>Promise<DownloadData>,onRefresh:()=>void){
 signal.throwIfAborted()
 if(!input.mediaUrl)throw Error('此作品请使用桌面版下载')
 try{return await transfer(input.mediaUrl)}catch(error){
  signal.throwIfAborted()
  if(input.native||input.type==='image'||!/403|410|过期|资源.*变化|重新解析/.test(String(error)))throw error
  onRefresh()
  const data=await refresh();signal.throwIfAborted()
  if(data.type==='image')throw error
  const ext=input.sourceExt||input.ext
  const choices=(data.formats??[]).filter(f=>f.ext===ext&&(input.outputFormat==='mp3'||Boolean(f.audioOnly)===(input.type==='audio')))
  const selected=input.formatId?choices.find(f=>f.id===input.formatId):choices.length===1?choices[0]:undefined
  const url=selected?.url??(!input.formatId&&!data.formats?.length&&data.type===input.type?data.url:undefined)
  if(!url||!url.startsWith('https://'))throw error
  signal.throwIfAborted()
  return transfer(url)
 }
}
