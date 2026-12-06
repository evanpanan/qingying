import test from 'node:test'
import assert from 'node:assert/strict'
import {creationFacts} from '../src/seo/creation-content'
import {pageSchema,routeForPath,SITE_URL} from '../src/seo/routes'
import {guides,guideActionPath} from '../src/seo/guides'
import {llmsIndex} from '../src/seo/llms'
import {setRenderLocale,t,localizedPath} from '../src/i18n/core'
test('AI facts, guides and machine index agree on current capabilities in every language',()=>{
 try{for(const locale of ['zh','en','ja'] as const){setRenderLocale(locale);const route=routeForPath('/ai-studio')!,schema=pageSchema(route) as any,index=llmsIndex()
  assert.equal(schema.about['@type'],'SoftwareApplication');assert(!schema.about.aggregateRating&&!schema.about.review&&!schema.about.offers)
  for(const f of creationFacts){assert(schema.about.featureList.includes(t(f.label)+': '+t(f.value)));assert(index.includes(t(f.value)));if(locale!=='zh')assert(!/[\u3400-\u9fff]/.test(locale==='en'?t(f.value):''))}
  for(const path of ['/guides/video-translation','/guides/ai-video-clips']){const g=guides.find(x=>x.path===path)!;assert(g);assert(index.includes(SITE_URL+localizedPath(path)));assert.equal(g.updatedAt,'2026-12-06')}
  assert(guideActionPath(guides.find(x=>x.path==='/guides/video-translation')!).includes('mode=language'))
  assert(index.includes(SITE_URL+localizedPath('/ai-studio')));assert(!index.includes('/api/'));assert(!index.includes('ratingValue'))
 }}finally{setRenderLocale('zh')}
})
