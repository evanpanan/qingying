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
