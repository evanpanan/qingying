/// <reference lib="webworker" />
import {translateSpeech,transcribeSpeech,KOKORO} from '../../desktop-ai/translation-core.mjs'
import {modelFetch} from './model-fetch'
const nativeFetch=modelFetch(globalThis.fetch.bind(globalThis))
globalThis.fetch=(input:RequestInfo|URL,init?:RequestInit)=>{const url=String(input instanceof Request?input.url:input);if(url.startsWith('https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/'))return nativeFetch(url.replace('https://huggingface.co/','https://hf-mirror.com/').replace('/resolve/main/',`/resolve/${KOKORO.revision}/`),init);return nativeFetch(input,init)}
self.onmessage=async event=>{
 try{const {samples,duration,voice,dub,task,language,strictTiming}=event.data;
 if(task==='transcribe'){const pcm=new Float32Array(samples),rows=[];for(let start=0;start<duration;start+=60){const length=Math.min(60,duration-start),part=await transcribeSpeech(pcm.slice(Math.round(start*16000),Math.round((start+length)*16000)),length,{language,strictTiming,progress:(text:string)=>self.postMessage({type:'progress',text})});rows.push(...part.map(row=>({...row,start:row.start+start,end:row.end+start})));self.postMessage({type:'progress',text:'正在提取视频文案…',rows,progress:10+Math.round((start+length)/duration*85)})}if(!rows.length)throw Error('未识别到清晰人声，请确认视频有语音');self.postMessage({type:'done',result:{rows}});return}
 const result=await translateSpeech(new Float32Array(samples),duration,{voice,dub,progress:(text:string)=>self.postMessage({type:'progress',text})});self.postMessage({type:'done',result},result.audio.map((a:{samples:Float32Array})=>a.samples.buffer))}catch(error){self.postMessage({type:'error',error:error instanceof Error?error.message:'翻译失败'})}
}
