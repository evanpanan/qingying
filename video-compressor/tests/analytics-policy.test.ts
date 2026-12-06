import test from 'node:test'
import assert from 'node:assert/strict'
import {createAnalyticsGate} from '../src/lib/analytics-policy'

const valid={enabled:true,token:'phc_test',host:'https://eu.i.posthog.com'}
const config={token:valid.token,host:valid.host}

test('normal startup shares config with subsequent operations',async()=>{
 let calls=0
 const gate=createAnalyticsGate(()=>true,async()=>{calls++;return Response.json(valid)})
 assert.deepEqual(await gate.ready(),config)
 assert.deepEqual(await gate.ready(),config)
 assert.equal(calls,1)
})

test('first timeout drops that event; a later operation recovers in the same process without replay',async()=>{
 let clock=0,calls=0
 const sent:string[]=[]
 const gate=createAnalyticsGate(()=>true,async()=>{if(++calls===1)throw new DOMException('timeout','TimeoutError');return Response.json(valid)},()=>clock)
 const operation=async(event:string)=>{if(await gate.ready())sent.push(event)}
 await operation('timed-out')
 clock=29_999;await operation('cooldown')
 assert.equal(calls,1);assert.deepEqual(sent,[])
 clock=30_000;await operation('recovered')
 assert.equal(calls,2);assert.deepEqual(sent,['recovered'])
 await operation('next');assert.equal(calls,2)
 assert.deepEqual(sent,['recovered','next'])
})

test('continuous offline traffic is rate limited with exponential cooldown capped at five minutes',async()=>{
 let clock=0,calls=0
 const gate=createAnalyticsGate(()=>true,async()=>{calls++;throw new TypeError('offline')},()=>clock)
 for(const delay of [30_000,60_000,120_000,240_000,300_000,300_000]){
  const before=calls
  assert.equal(await gate.ready(),null);assert.equal(calls,before+1)
  for(let i=0;i<100;i++)assert.equal(await gate.ready(),null)
  assert.equal(calls,before+1)
  clock+=delay-1;assert.equal(await gate.ready(),null);assert.equal(calls,before+1)
  clock++
 }
})

test('concurrent startup and retry operations each share one in-flight request',async()=>{
 let clock=0,calls=0
 let resolve!:(response:Response)=>void,reject!:(reason:unknown)=>void
 const gate=createAnalyticsGate(()=>true,()=>{calls++;return new Promise<Response>((yes,no)=>{resolve=yes;reject=no})},()=>clock)
 const first=Array.from({length:20},()=>gate.ready())
 assert.equal(calls,1);reject(new DOMException('timeout','TimeoutError'))
 assert.deepEqual(await Promise.all(first),Array(20).fill(null))
 clock=30_000
 const retry=Array.from({length:20},()=>gate.ready())
 assert.equal(calls,2);resolve(Response.json(valid))
 assert.deepEqual(await Promise.all(retry),Array(20).fill(config))
})

test('user opt-out suppresses config requests, retries and results after an in-flight request',async()=>{
 let enabled=false,clock=0,calls=0
 let deliver!:(response:Response)=>void
 const gate=createAnalyticsGate(()=>enabled,()=>{calls++;return new Promise<Response>(resolve=>{deliver=resolve})},()=>clock)
 assert.equal(await gate.ready(),null);assert.equal(calls,0)
 enabled=true;const pending=gate.ready();assert.equal(calls,1)
 enabled=false;deliver(Response.json(valid));assert.equal(await pending,null)
 clock=1_000_000;assert.equal(await gate.ready(),null);assert.equal(calls,1)
 enabled=true;assert.deepEqual(await gate.ready(),config);assert.equal(calls,1)
 const failing=createAnalyticsGate(()=>enabled,async()=>{calls++;throw Error('offline')},()=>clock)
 await failing.ready();enabled=false;clock+=1_000_000
 assert.equal(await failing.ready(),null);assert.equal(calls,2)
})

test('explicit remote opt-out and invalid credentials remain disabled without retry',async()=>{
 for(const value of [{...valid,enabled:false},{...valid,enabled:'true'},{...valid,token:'private_key'},{...valid,host:'https://example.invalid'}]){
  let calls=0,clock=0
  const gate=createAnalyticsGate(()=>true,async()=>{calls++;return Response.json(value)},()=>clock)
  assert.equal(await gate.ready(),null)
  clock=10_000_000;assert.equal(await gate.ready(),null);assert.equal(calls,1)
 }
})

test('temporary HTTP failures and broken JSON can recover; non-retryable HTTP errors stay blocked',async()=>{
 for(const status of [408,425,429,500,503]){
  let calls=0,clock=0
  const gate=createAnalyticsGate(()=>true,async()=>++calls===1?new Response('',{status}):Response.json(valid),()=>clock)
  assert.equal(await gate.ready(),null);clock=30_000
  assert.deepEqual(await gate.ready(),config);assert.equal(calls,2)
 }
 let calls=0,clock=0
 const malformed=createAnalyticsGate(()=>true,async()=>++calls===1?new Response('<html>'):Response.json(valid),()=>clock)
 assert.equal(await malformed.ready(),null);clock=30_000
 assert.deepEqual(await malformed.ready(),config)
 for(const status of [401,403,404]){
  let calls=0
  const gate=createAnalyticsGate(()=>true,async()=>{calls++;return new Response('',{status})},()=>clock)
  assert.equal(await gate.ready(),null);clock+=1_000_000
  assert.equal(await gate.ready(),null);assert.equal(calls,1)
 }
})
