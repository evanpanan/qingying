import test from 'node:test'
import assert from 'node:assert/strict'
import {openCreation,takeCreationRequest,saveCreationSource,restoreCreationSource} from '../src/lib/creation-entry'
import {routeForPage,pageForHash,languageAlternates} from '../src/seo/routes'
import {setRenderLocale} from '../src/i18n/core'
test('creation navigation transfers a source once, without parsing or putting media URLs in the address bar',()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'window'),events=new EventTarget(),storage=new Map<string,string>(),location={hash:''},received:string[]=[]
 const mock={location,dispatchEvent:(e:Event)=>{received.push(e.type);return events.dispatchEvent(e)},sessionStorage:{getItem:(k:string)=>storage.get(k),setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)}}
 Object.defineProperty(globalThis,'window',{value:mock,configurable:true})
 try{const source={url:'https://example.com/original',mediaUrl:'https://example.com/media?signature=private',title:'用户原文'}
  openCreation(source,'language');assert.equal(location.hash,'create');assert(!location.hash.includes('private'));assert.deepEqual(received,['lightvid:navigate','lightvid:creation-source']);assert.deepEqual(takeCreationRequest(),{source,intent:'language'});assert.equal(takeCreationRequest(),undefined)
  saveCreationSource(source);assert.deepEqual(restoreCreationSource(),source);saveCreationSource();assert.equal(restoreCreationSource(),undefined)
  storage.set('lightvid:workspace:creation-source','{"url":"javascript:alert(1)","title":"x"}');assert.equal(restoreCreationSource(),undefined)
  const loc=mock.location as any;loc.href='https://www.lightvid.app/en/ai-studio?mode=language&keep=ok';(mock as any).history={replaceState:(_a:any,_b:any,path:string)=>{loc.href=new URL(path,'https://www.lightvid.app').href}};assert.deepEqual(takeCreationRequest(),{intent:'language'});assert(!loc.href.includes('mode='));assert(loc.href.includes('keep=ok'));assert.equal(takeCreationRequest(),undefined)
  for(const locale of ['zh','en','ja'] as const){setRenderLocale(locale);assert.equal(routeForPage(pageForHash('#create')!),locale==='zh'?'/ai-studio':`/${locale}/ai-studio`)}
  assert.equal(languageAlternates('/en/ai-studio?source=private')['x-default'],'https://www.lightvid.app/ai-studio')
 }finally{setRenderLocale('zh');if(descriptor)Object.defineProperty(globalThis,'window',descriptor);else delete (globalThis as any).window}
})
