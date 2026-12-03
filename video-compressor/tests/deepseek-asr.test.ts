import test from 'node:test'
import assert from 'node:assert/strict'
import {recognizeDeepSeek,wavDuration,SpeechError} from '../server/deepseek-asr'
function wav(seconds=1){const audio=new Uint8Array(44+seconds*32000),v=new DataView(audio.buffer);const tag=(at:number,text:string)=>audio.set(new TextEncoder().encode(text),at);tag(0,'RIFF');v.setUint32(4,audio.length-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,audio.length-44,true);return audio}
const signal=new AbortController().signal
test('recognition uses fixed provider, multipart WAV, server key and no invented timestamps',async()=>{
 let called=0;const request:typeof fetch=async(url,options)=>{called++;assert.equal(url,'https://api.deepseek.com/v1/tools/asr');assert.equal(options?.redirect,'error');assert.equal(new Headers(options?.headers).get('Authorization'),'Bearer server-key');const form=options?.body;assert(form instanceof FormData);assert.equal((form.get('file') as File).size,32044);return Response.json({text:'交易的本质就是等',duration_ms:1000})}
 assert.deepEqual(await recognizeDeepSeek(wav(),'server-key',signal,request),{text:'交易的本质就是等',duration:1,timing:'none'});assert.equal(called,1)
})
test('missing key, invalid WAV and audio over 120s fail before a paid request',async()=>{
 let called=0;const request:typeof fetch=async()=>{called++;throw Error('must not call')}
 for(const [audio,key] of [[wav(),''],[new Uint8Array(80),'key'],[wav(121),'key']] as const)await assert.rejects(recognizeDeepSeek(audio,key,signal,request),SpeechError)
 assert.equal(called,0);assert.equal(wavDuration(wav(120)),120)
})
test('upstream failures are sanitized and never blindly retried',async()=>{
 let called=0;await assert.rejects(recognizeDeepSeek(wav(),'secret',signal,async()=>{called++;return new Response('secret provider diagnostics',{status:429})}),error=>error instanceof SpeechError&&error.code==='SERVICE_BUSY'&&error.retryable&&!error.message.includes('secret'));assert.equal(called,1)
})
test('invalid or silent replies cannot be reported as a successful transcript',async()=>{
 for(const value of [{text:'',duration_ms:1000},{text:'hello',duration_ms:9000},{text:'hello',duration_ms:'1000'}])await assert.rejects(recognizeDeepSeek(wav(),'key',signal,async()=>Response.json(value)),SpeechError)
})
