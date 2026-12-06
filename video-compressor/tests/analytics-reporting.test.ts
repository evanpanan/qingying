import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const flush=()=>new Promise(resolve=>setImmediate(resolve))
const valid={enabled:true,token:'phc_test',host:'https://eu.i.posthog.com'}

for(const native of [false,true])test(`${native?'Mac':'web'} production send recovers after timeout with unchanged fields and no old events`,async t=>{
 let clock=0,requests=0
 const captures:Record<string,any>[]=[]
 const store=new Map<string,string>()
 t.mock.method(performance,'now',()=>clock)
 Object.defineProperty(globalThis,'window',{configurable:true,value:new EventTarget()})
 Object.defineProperty(globalThis,'location',{configurable:true,value:{hostname:'www.lightvid.app'}})
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>store.get(key)??null,setItem:(key:string,value:string)=>store.set(key,value)}})
 t.after(()=>{for(const key of ['window','location','localStorage'])Reflect.deleteProperty(globalThis,key)})
 t.mock.method(globalThis,'fetch',async(url:any,options:any)=>{
  if(url==='https://www.lightvid.app/api/analytics-config'){
   requests++;assert.equal(options.credentials,'omit');assert(options.signal instanceof AbortSignal)
   if(requests===1)throw new DOMException('timed out','TimeoutError')
   return Response.json(valid)
  }
  assert.equal(url,valid.host+'/i/v0/e/')
  assert.equal(options.method,'POST');captures.push(JSON.parse(options.body));return new Response('')
 })
 // Run the unchanged production sender, substituting only build-time imports/env.
 let source=readFileSync(new URL('../src/lib/product-analytics.ts',import.meta.url),'utf8')
 source=source.replace("import release from '../../release-notes.json'","const release={version:'test'}")
 source=source.replace("import {isTauri} from './env'",`const isTauri=()=>${native}`)
 for(const name of ['usage-events','analytics-policy'])source=source.replace(`'./${name}'`,JSON.stringify(new URL(`../src/lib/${name}.ts`,import.meta.url).href))
 source=source.replaceAll('import.meta.env?.PROD','true')
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2023}}).outputText
 const app=await import('data:text/javascript;base64,'+Buffer.from(js+`\n// ${native}`).toString('base64'))
 await app.initProductAnalytics()
 app.beginFeature('parse_link')('success');await flush();assert.equal(requests,1);assert.equal(captures.length,0)
 clock=30_000
 app.beginFeature('download_video')('success');await flush()
 assert.equal(requests,2);assert.deepEqual(captures.map(x=>x.event),['功能开始','功能完成'])
 assert.equal(captures[0].distinct_id,captures[1].distinct_id)
 assert.deepEqual(captures[0].properties,{$process_person_profile:false,$geoip_disable:true,$ip:null,source:native?'桌面版':'网页版',app_version:'test',feature:'下载视频'})
 assert.deepEqual(captures[1].properties,{...captures[0].properties,outcome:'成功',duration_ms:0})
 assert.equal(captures[0].api_key,valid.token)
 assert.deepEqual(Object.keys(captures[0]).sort(),['api_key','distinct_id','event','properties','timestamp'])
 app.setUsageEnabled(false)
 app.beginFeature('download_audio')('success');await flush()
 assert.equal(requests,2);assert.equal(captures.length,2)
})
