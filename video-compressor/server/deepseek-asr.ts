/** Server-only speech recognition. This module does not expose a public paid API. */
export class SpeechError extends Error {
 constructor(public code:string,public retryable=false){super(code);this.name='SpeechError'}
}
export function wavDuration(audio:Uint8Array){
 const fail=()=>{throw new SpeechError('INVALID_AUDIO')}
 if(audio.length<44||audio.length>3_840_128)fail()
 const view=new DataView(audio.buffer,audio.byteOffset,audio.byteLength),tag=(n:number)=>String.fromCharCode(...audio.subarray(n,n+4))
 if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||view.getUint32(4,true)+8!==audio.length)fail()
 let valid=false,bytes=0,offset=12
 while(offset+8<=audio.length){
  const type=tag(offset),size=view.getUint32(offset+4,true),start=offset+8
  if(start+size>audio.length)fail()
  if(type==='fmt '){
   if(valid||size<16||view.getUint16(start,true)!==1||view.getUint16(start+2,true)!==1||view.getUint32(start+4,true)!==16000||view.getUint32(start+8,true)!==32000||view.getUint16(start+12,true)!==2||view.getUint16(start+14,true)!==16)fail()
   valid=true
  }
  if(type==='data'){if(bytes||!size||size%2)fail();bytes=size}
  offset=start+size+(size%2)
 }
 if(!valid||!bytes||offset!==audio.length||bytes/32000>120)fail()
 return bytes/32000
}
export async function recognizeDeepSeek(audio:Uint8Array,apiKey:string,signal:AbortSignal,request:typeof fetch=fetch){
 if(!apiKey?.trim())throw new SpeechError('CONFIG_MISSING')
 const duration=wavDuration(audio);signal.throwIfAborted()
 const form=new FormData();form.append('file',new Blob([audio.slice().buffer as ArrayBuffer],{type:'audio/wav'}),'speech.wav')
 let response:Response
 try{response=await request('https://api.deepseek.com/v1/tools/asr',{method:'POST',headers:{Authorization:`Bearer ${apiKey}`},body:form,redirect:'error',signal})}
 catch(error){if(signal.aborted)throw error;throw new SpeechError('SERVICE_UNAVAILABLE',true)}
 if(!response.ok)throw new SpeechError(response.status===401||response.status===403?'PROVIDER_AUTH_FAILED':response.status===402?'PROVIDER_BALANCE_LOW':response.status===429?'SERVICE_BUSY':'SERVICE_UNAVAILABLE',[429,503,504].includes(response.status))
 const reader=response.body?.getReader();if(!reader)throw new SpeechError('INVALID_RESPONSE')
 const parts:Uint8Array[]=[];let length=0
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>256*1024)throw new SpeechError('INVALID_RESPONSE');parts.push(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 const bytes=new Uint8Array(length);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length}
 let result:any;try{result=JSON.parse(new TextDecoder().decode(bytes))}catch{throw new SpeechError('INVALID_RESPONSE')}
 if(typeof result.text!=='string'||!result.text.trim())throw new SpeechError('NO_SPEECH')
 if(typeof result.duration_ms!=='number'||!Number.isFinite(result.duration_ms)||Math.abs(result.duration_ms/1000-duration)>1)throw new SpeechError('INVALID_RESPONSE')
 // DeepSeek returns text only. Do not fabricate word/sentence timestamps or SRT.
 return {text:result.text.trim(),duration,timing:'none' as const}
}
