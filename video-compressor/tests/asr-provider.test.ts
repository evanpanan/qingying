import test from 'node:test'
import assert from 'node:assert/strict'
import {submitASR,pollASR} from '../server/asr-provider'
const config={apiKey:'test-secret',workspace:'test-workspace'},signal=new AbortController().signal
const response=(value:unknown)=>new Response(JSON.stringify(value))
test('付费识别未配置时拒绝调用，不接受任意文件地址',async()=>{
 let calls=0;const request=(async()=>{calls++;return response({})}) as typeof fetch
 await assert.rejects(submitASR('https://www.lightvid.app/api/proxy?url=test',{apiKey:'',workspace:''},signal,request));assert.equal(calls,0)
 await assert.rejects(submitASR('https://127.0.0.1/a',config,signal,request));assert.equal(calls,0)
})
test('异步任务不虚构进度，取回原文与实际时间戳，密钥不发送给结果存储',async()=>{
 const task='12345678-1234',url='https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/result.json';let index=0
 const request=(async(input:any,options:any)=>{
  const endpoint=String(input);assert.equal(options.redirect,'error')
  if(index++===0){assert.equal(JSON.parse(options.body).model,'fun-asr');assert.equal(options.headers['X-DashScope-Async'],'enable');return response({output:{task_id:task}})}
  if(endpoint.endsWith('/tasks/'+task))return response({output:{task_status:'SUCCEEDED',results:[{subtask_status:'SUCCEEDED',transcription_url:url}]}})
  assert.equal(endpoint,url);assert.equal(options.headers,undefined);return response({transcripts:[{sentences:[{text:'交易的本质就是等',begin_time:200,end_time:1800}]}]})
 }) as typeof fetch
 assert.equal(await submitASR('https://www.lightvid.app/api/proxy?url=https%3A%2F%2Fpublic.example%2Fa.mp4',config,signal,request),task)
 assert.deepEqual(await pollASR(task,config,signal,request),{status:'done',rows:[{text:'交易的本质就是等',start:.2,end:1.8}]})
 assert.deepEqual(await pollASR(task,config,signal,async()=>response({output:{task_status:'RUNNING'}})),{status:'waiting'})
 await assert.rejects(pollASR(task,config,signal,async()=>response({output:{task_status:'SUCCEEDED',results:[{subtask_status:'SUCCEEDED',transcription_url:'http://127.0.0.1/secret'}]}})),/Untrusted/)
})
