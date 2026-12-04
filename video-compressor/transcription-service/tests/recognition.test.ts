import test from 'node:test'
import assert from 'node:assert/strict'
import { recognizeWav } from '../server/recognition.js'
test('worker sends Bearer without Origin, never returns signed URLs/provider diagnostics',async()=>{
 let calls=0
 const request=(async(url,options)=>{
  calls++;assert.equal(url,'https://www.lightvid.app/api/transcribe')
  assert.equal(new Headers(options?.headers).has('Origin'),false)
  assert.equal(new Headers(options?.headers).get('Authorization'),'Bearer '+'x'.repeat(48))
  return Response.json({ok:true,text:'原始文案'})
 }) as typeof fetch
 const answer=await recognizeWav(new Uint8Array(44),'x'.repeat(48),request)
 assert.deepEqual(answer,{text:'原始文案'});assert.equal(calls,1)
})
test('ambiguous provider/network failures do not retry paid calls',async()=>{
 for(const response of [()=>{throw Error('https://signed.example/?key=secret')},()=>Response.json({code:'TIMEOUT',error:'private diagnostic'},{status:502})]){
  let calls=0
  const answer=await recognizeWav(new Uint8Array(44),'x'.repeat(48),(async()=>{calls++;return response()}) as typeof fetch)
  assert.equal(calls,1);assert.equal(answer.error?.code,'BILLING_OUTCOME_UNKNOWN');assert.equal(answer.error?.retryable,false)
  assert.ok(!JSON.stringify(answer).includes('secret'))
 }
})
test('definite busy rejections and depleted provider balance are distinguishable',async()=>{
 for(const code of ['SERVICE_BUSY','PROVIDER_BALANCE_LOW']){
  const answer=await recognizeWav(new Uint8Array(44),'x'.repeat(48),(async()=>Response.json({code},{status:429})) as typeof fetch)
  assert.equal(answer.error?.code,code)
 }
})
