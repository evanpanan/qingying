import test from 'node:test'
import assert from 'node:assert/strict'
import {modelFetch} from '../src/lib/model-fetch.ts'
const url='https://hf-mirror.com/onnx-community/whisper-small/resolve/pinned/config.json'
test('模型镜像连接失败后切换备用源，保留请求头和响应内容',async()=>{const calls:string[]=[];const fetcher=modelFetch((async(input,init)=>{calls.push(String(input));assert.equal(new Headers(init?.headers).get('Range'),'bytes=0-1023');if(calls.length===1)throw new TypeError('Load failed');return new Response('model')}) as typeof fetch);assert.equal(await(await fetcher(url,{headers:{Range:'bytes=0-1023'}})).text(),'model');assert(calls[1].startsWith('https://huggingface.co/'))})
test('普通接口不重试到模型源，双源失败有中文原因',async()=>{let n=0;const fetcher=modelFetch((async()=>{n++;throw new TypeError('Load failed')}) as typeof fetch);await assert.rejects(fetcher(url),/语音模型下载失败/);assert.equal(n,2);n=0;await assert.rejects(fetcher('https://example.com/api'),/Load failed/);assert.equal(n,1)})
