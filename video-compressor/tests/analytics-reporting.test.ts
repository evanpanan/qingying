import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'

const flush=()=>new Promise(resolve=>setImmediate(resolve))
const valid={enabled:true,token:'phc_test',host:'https://eu.i.posthog.com'}

for(const native of [false,true])test(`${native?'Mac':'web'} production send recovers after timeout with unchanged fields and no old events`,async t=>{
 let clock=0,requests=0
 const captures:Record<string,any>[]=[]
 let rejectPost=false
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
  assert.equal(options.method,'POST')
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
  assert.equal(options.keepalive,true)
  captures.push(JSON.parse(options.body))
  if(rejectPost)throw new TypeError('offline')
  return new Response('')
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
 // Config recovery never queues a failed event POST for a later operation.
 rejectPost=true
 const done=app.beginFeature('compress')
 done('failed');done('success');await flush()
 rejectPost=false;clock+=300_000
 app.beginFeature('convert')('cancelled');await flush()
 assert.deepEqual(captures.slice(2).map(x=>[x.properties.feature,x.properties.outcome]),[
  ['视频压缩',undefined],['视频压缩','失败'],['格式转换',undefined],['格式转换','取消'],
 ])
 assert.equal(requests,2)
 if(!native){
  let click:((event:unknown)=>void)|undefined
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
   addEventListener:(type:string,listener:typeof click)=>{assert.equal(type,'click');click=listener},
   removeEventListener:(_:string,listener:typeof click)=>{assert.equal(click,listener);click=undefined}
  }})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const stop=app.observeDesktopDownloadClicks()
  const base='https://github.com/evanpanan/qingying/releases/download/v1.31.0/'
  const fire=(href:string,isTrusted=true)=>click?.({isTrusted,target:{closest:()=>({href})}})
  const pkg=base+'LightVid_1.31.0_aarch64.pkg'
  fire(pkg,false);fire(pkg.replace('github.com','example.org'));fire(base+'latest.json')
  fire(pkg+'?ignored=private');fire(base+'_1.31.0_aarch64.dmg')
  fire(base+'LightVid_1.31.0_x64-setup.exe');fire(base+'LightVid_1.31.0_x64.msi')
  fire(base+'LightVid_1.30.0_x64.msi');fire(base+'unknown.exe');await flush()
  stop();fire(pkg);await flush()
  const {feature:_,...common}=captures[0].properties
  assert.deepEqual(captures.slice(6).map(x=>[x.event,x.properties]),[
   ['桌面版下载点击',{...common,format:'pkg'}],['桌面版下载点击',{...common,format:'dmg'}],
   ['桌面版下载点击',{...common,format:'exe'}],['桌面版下载点击',{...common,format:'msi'}],
  ])
 }
 const previous=captures.length
 app.setUsageEnabled(false)
 app.beginFeature('download_audio')('success');await flush()
 assert.equal(requests,2);assert.equal(captures.length,previous)
})
