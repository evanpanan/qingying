import test from 'node:test'
import assert from 'node:assert/strict'
import {chooseSpeechSource} from '../desktop-ai/speech-native.mjs'
test('首次模型下载选择可用快源并取消慢源，双源失败给出可读错误',async()=>{
 let aborted=false
 const fetcher=(async(input:any,options:any)=>{if(String(input).startsWith('https://hf-mirror.com'))return new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>{aborted=true;reject(Error('aborted'))},{once:true}));return new Response(new Uint8Array([0]),{status:206,headers:{'Content-Range':'bytes 0-0/100'}})}) as typeof fetch
 assert.equal(await chooseSpeechSource({name:'test.bin',size:100},fetcher),'https://huggingface.co');assert(aborted)
 await assert.rejects(chooseSpeechSource({name:'test.bin',size:100},async()=>new Response('bad',{status:503})),/语音模型下载失败/)
})
