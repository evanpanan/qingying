import test from 'node:test'
import assert from 'node:assert/strict'
import {seoRoutes,SITE_URL,pageSchema,routeForPath,routeForPage,pageForHash} from '../src/seo/routes'

test('SEO routes have unique canonical addresses, titles and descriptions',()=>{
 for(const field of ['path','title','description'] as const)assert.equal(new Set(seoRoutes.map(route=>route[field])).size,seoRoutes.length)
 assert.equal(SITE_URL,'https://www.lightvid.app')
 for(const route of seoRoutes){assert.equal(routeForPath(route.path+'/')?.path,route.path);assert.equal(pageSchema(route).url,SITE_URL+route.path)}
 assert.equal(routeForPath('/not-a-tool'),undefined)
})
test('legacy hashes map to functional tool paths, local transcript stays secondary',()=>{
 assert.equal(routeForPage(pageForHash('#cleanup')!),'/video-repair')
 assert.equal(routeForPage('transcribe'),'/')
 assert.equal(pageForHash('#desktop'),undefined)
 assert.equal(seoRoutes.find(route=>route.path==='/video-to-text')?.page,'download')
})

test('指南的文章和面包屑信息对应实际语言网址，不虚构评分',async()=>{
 const {guides}=await import('../src/seo/guides')
 const {setRenderLocale}=await import('../src/i18n/core')
 try{for(const locale of ['zh','en'] as const){setRenderLocale(locale);for(const guide of guides){const graph=(pageSchema(guide) as any)['@graph'];const schema=graph.find((node:any)=>node['@type']==='Article'),breadcrumb=graph.find((node:any)=>node['@type']==='BreadcrumbList');assert(schema);assert(breadcrumb);assert.equal(schema.inLanguage,locale==='en'?'en':'zh-CN');assert.equal(schema.dateModified,guide.updatedAt);assert.equal(breadcrumb.itemListElement.at(-1)?.item,schema.url);assert(!('breadcrumb' in schema));assert(!('aggregateRating' in schema))}}}finally{setRenderLocale('zh')}
})

test('工具说明中英共用组件，简介和步骤可见且没有折叠或隐藏副本',async()=>{
 const {createElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server')
 const {registerHooks}=await import('node:module')
 const hook=registerHooks({load(url,context,next){return url.endsWith('.css')?{format:'module',source:'export {}',shortCircuit:true}:next(url,context)}})
 const {ToolHelp}=await import('../src/seo/SeoContent');hook.deregister()
 const {setRenderLocale,t,localizedPath}=await import('../src/i18n/core')
 try{for(const locale of ['zh','en'] as const){setRenderLocale(locale);for(const route of seoRoutes.filter(r=>r.path!=='/')){
  const html=renderToStaticMarkup(createElement(ToolHelp,{route}))
  for(const copy of [route.summary,...route.steps]){assert(html.includes(t(copy)));if(locale==='en')assert(!/[\u3400-\u9fff]/.test(t(copy)))}
  assert.equal((html.match(/<li>/g)||[]).length,3)
  assert(!/<details|hidden=|display:\s*none/i.test(html));assert(html.includes(`href="${localizedPath('/guides')}`))
 }}}finally{setRenderLocale('zh')}
})

test('查询参数与片段不进入 canonical 和语言替代地址',async()=>{
 const {setRenderLocale}=await import('../src/i18n/core'),{localizedSearchPage,languageAlternates}=await import('../src/seo/routes')
 try{for(const locale of ['zh','en'] as const){setRenderLocale(locale)
  const route={...seoRoutes[4],path:'/en/video-converter/?format=mp3#result'}
  assert.equal(localizedSearchPage(route).path,locale==='en'?'/en/video-converter':'/video-converter')
  assert.deepEqual(languageAlternates(route.path),{'zh-CN':SITE_URL+'/video-converter',en:SITE_URL+'/en/video-converter',ja:SITE_URL+'/ja/video-converter','x-default':SITE_URL+'/video-converter'})
 }}finally{setRenderLocale('zh')}
})

test('客户端从指南切换工具并切换语言时更新同一套元数据，不遗留文章信息',async()=>{
 const {updateMetadata,localizedSearchPage,languageAlternates}=await import('../src/seo/routes')
 const {guides}=await import('../src/seo/guides'),{setRenderLocale}=await import('../src/i18n/core')
 // Minimal head DOM adapter: exercise the real updater without a browser dependency.
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
 const nodes:Array<Record<string,any>>=[]
 const document={title:'',head:{appendChild(node:Record<string,any>){nodes.push(node)}},
  createElement(tag:string){return {tag,setAttribute(key:string,value:string){this[key]=value}} as Record<string,any>},
  getElementById(id:string){return nodes.find(n=>n.id===id)},
  querySelector(selector:string){const tag=/^[a-z]+/.exec(selector)?.[0],attrs=[...selector.matchAll(/\[([^=\]]+)="?([^"\]]+)"?\]/g)];return nodes.find(n=>n.tag===tag&&attrs.every(([,key,value])=>n[key]===value))}}
 Object.defineProperty(globalThis,'document',{value:document,configurable:true})
 try{for(const locale of ['en','zh','ja','en'] as const){setRenderLocale(locale);for(const route of [guides[0],seoRoutes[4],seoRoutes[3],routeForPath('/ai-studio')!]){
  updateMetadata({...route,path:route.path+'?mode=clip#result'})
  const page=localizedSearchPage(route),canonical=nodes.filter(n=>n.rel==='canonical')
  assert.equal(canonical.length,1);assert.equal(canonical[0].href,SITE_URL+page.path);assert.equal(document.title,page.title)
  assert.equal(nodes.filter(n=>n.id==='page-schema').length,1)
  assert.equal(nodes.find(n=>n.name==='description')?.content,page.description)
  assert.equal(nodes.find(n=>n.property==='og:url')?.content,SITE_URL+page.path)
  assert.equal(nodes.find(n=>n.name==='twitter:title')?.content,page.title)
  assert.equal(nodes.find(n=>n.property==='og:type')?.content,route.path.startsWith('/guides/')?'article':'website')
  for(const [lang,url] of Object.entries(languageAlternates(route.path))){const links=nodes.filter(n=>n.hreflang===lang);assert.equal(links.length,1);assert.equal(links[0].href,url)}
  assert.deepEqual(JSON.parse(nodes.find(n=>n.id==='page-schema')!.textContent),pageSchema(route))
 }}}finally{setRenderLocale('zh');if(previous)Object.defineProperty(globalThis,'document',previous);else Reflect.deleteProperty(globalThis,'document')}
})
