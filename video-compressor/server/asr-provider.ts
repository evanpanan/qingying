/** Server-only adapter. No public paid endpoint is enabled by this module. */
export interface ASRConfig {apiKey:string;workspace:string}
export interface ASRRow {text:string;start:number;end:number}
function base(config:ASRConfig){
 if(!config.apiKey||!/^[a-zA-Z0-9-]+$/.test(config.workspace))throw Error('ASR credentials are not configured')
 return `https://${config.workspace}.cn-beijing.maas.aliyuncs.com/api/v1`
}
async function json(response:Response){if(!response.ok)throw Error(`ASR upstream status ${response.status}`);return response.json()}
export async function submitASR(media:string,config:ASRConfig,signal:AbortSignal,request:typeof fetch=fetch){
 const endpoint=base(config),url=new URL(media)
 if(url.origin!=='https://www.lightvid.app'||url.pathname!=='/api/proxy'||!url.searchParams.get('url')||url.username||url.password)throw Error('Only validated LightVid media proxy URLs are accepted')
 const result=await json(await request(endpoint+'/services/audio/asr/transcription',{method:'POST',redirect:'error',signal,headers:{Authorization:`Bearer ${config.apiKey}`,'Content-Type':'application/json','X-DashScope-Async':'enable'},body:JSON.stringify({model:'fun-asr',input:{file_urls:[url.href]},parameters:{channel_id:[0]}})}))
 if(!/^[a-zA-Z0-9-]{8,128}$/.test(result.output?.task_id))throw Error('ASR returned an invalid task')
 return result.output.task_id as string
}
export async function pollASR(task:string,config:ASRConfig,signal:AbortSignal,request:typeof fetch=fetch):Promise<{status:'waiting'|'done';rows?:ASRRow[]}>{
 const endpoint=base(config)
 if(!/^[a-zA-Z0-9-]{8,128}$/.test(task))throw Error('Invalid ASR task')
 const result=await json(await request(endpoint+'/tasks/'+task,{redirect:'error',signal,headers:{Authorization:`Bearer ${config.apiKey}`}})),output=result.output
 if(['PENDING','RUNNING'].includes(output?.task_status))return {status:'waiting'}
 if(output?.task_status!=='SUCCEEDED')throw Error('ASR task failed')
 const file=output.results?.[0];if(file?.subtask_status!=='SUCCEEDED')throw Error('ASR media could not be read')
 const url=new URL(file.transcription_url)
 // Result URLs are signed OSS objects; never attach the provider API key to them.
 if(url.protocol!=='https:'||url.hostname!=='dashscope-result-bj.oss-cn-beijing.aliyuncs.com'||url.port||url.username||url.password)throw Error('Untrusted ASR result host')
 const response=await request(url,{redirect:'error',signal});if(!response.ok)throw Error('ASR result unavailable')
 const reader=response.body?.getReader();if(!reader)throw Error('Empty ASR result')
 const parts:Uint8Array[]= [];let length=0
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2*1024*1024)throw Error('ASR result exceeds limit');parts.push(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 const buffer=new Uint8Array(length);let offset=0;for(const part of parts){buffer.set(part,offset);offset+=part.length}
 const data=JSON.parse(new TextDecoder().decode(buffer)),rows:ASRRow[]=[]
 for(const transcript of data.transcripts??[])for(const sentence of transcript.sentences??[]){const text=String(sentence.text??'').trim(),start=Number(sentence.begin_time)/1000,end=Number(sentence.end_time)/1000;if(text&&Number.isFinite(start)&&Number.isFinite(end)&&start>=0&&end>start)rows.push({text,start,end})}
 if(!rows.length)throw Error('No recognized speech in ASR result')
 return {status:'done',rows}
}
