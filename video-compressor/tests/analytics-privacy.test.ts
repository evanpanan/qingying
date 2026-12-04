import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createAnalyticsGate,USAGE_PREFERENCE_KEY} from '../src/lib/analytics-policy'
import {usageEnabled,setUsageEnabled} from '../src/lib/product-analytics'
import {assertPrerenderedPage} from '../scripts/prerender-check'

const valid={enabled:true,token:'phc_test',host:'https://eu.i.posthog.com'}

test('new installs default on; a pre-upgrade off remains effective and skips even the config request',async t=>{
 const store=new Map<string,string>()
 t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected fetch')})
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:(key:string)=>store.get(key)??null,
  setItem:(key:string,value:string)=>store.set(key,value),
 }})
 Object.defineProperty(globalThis,'window',{configurable:true,value:new EventTarget()})
 t.after(()=>{Reflect.deleteProperty(globalThis,'localStorage');Reflect.deleteProperty(globalThis,'window')})
 assert.equal(usageEnabled(),true)
 store.set('lightvid-anonymous-statistics','off')
 assert.equal(usageEnabled(),false)
 const gate=createAnalyticsGate(usageEnabled,()=>fetch('https://example.invalid'))
 assert.equal(await gate.ready(),null)
 assert.equal((globalThis.fetch as typeof fetch & {mock:{callCount():number}}).mock.callCount(),0)
 setUsageEnabled(true)
 assert.equal(store.get(USAGE_PREFERENCE_KEY),'on')
 setUsageEnabled(false)
 assert.equal(usageEnabled(),false)
 assert.equal(store.get(USAGE_PREFERENCE_KEY),'off')
})

test('remote opt-out, HTTP error, invalid JSON or configuration, and timeout all fail closed',async()=>{
 const responses=[
  ()=>Promise.resolve(Response.json({...valid,enabled:false})),
  ()=>Promise.resolve(Response.json({...valid,enabled:'true'})),
  ()=>Promise.resolve(Response.json({...valid,host:'https://example.invalid'})),
  ()=>Promise.resolve(Response.json({...valid,token:'private_test'})),
  ()=>Promise.resolve(Response.json(valid,{status:503})),
  ()=>Promise.resolve(new Response('<html>Error</html>')),
  ()=>Promise.reject(new DOMException('timed out','TimeoutError')),
 ]
 for(const load of responses)assert.equal(await createAnalyticsGate(()=>true,load).ready(),null)
})

test('valid configuration allows events, but a preference changed while loading still blocks them',async()=>{
 let on=true
 let deliver:(response:Response)=>void=()=>{}
 const gate=createAnalyticsGate(()=>on,()=>new Promise(resolve=>{deliver=resolve}))
 const first=gate.ready()
 on=false
 deliver(Response.json(valid))
 assert.equal(await first,null)
 on=true
 assert.deepEqual(await gate.ready(),{token:valid.token,host:valid.host})
})

test('prerender requires the disclosed switch on privacy only',()=>{
 const heading='<h1>LightVid</h1>'
 const control='<label class="usage-preference"><input role="switch"></label>'
 assert.doesNotThrow(()=>assertPrerenderedPage('/privacy',heading+'PostHog DeepSeek'+control))
 assert.throws(()=>assertPrerenderedPage('/privacy',heading+'PostHog DeepSeek'),/expected one analytics preference switch/)
 assert.throws(()=>assertPrerenderedPage('/',heading+'<textarea id="share-link"></textarea>'+control),/outside privacy/)
})
