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
  for(const path of ['/guides/video-translation','/guides/ai-video-clips','/guides/voice-cloning']){const g=guides.find(x=>x.path===path)!;assert(g);assert(index.includes(SITE_URL+localizedPath(path)));assert.match(g.updatedAt,/^\d{4}-\d{2}-\d{2}$/)}
  assert(guideActionPath(guides.find(x=>x.path==='/guides/video-translation')!).includes('mode=language'))
  assert(index.includes(SITE_URL+localizedPath('/ai-studio')));assert(!index.includes('/api/'));assert(!index.includes('ratingValue'))
 }}finally{setRenderLocale('zh')}
})

test('Mac voice guide is discoverable from AI Studio and translation, with no browser cloning action',()=>{
 const voice=guides.find(g=>g.path==='/guides/voice-cloning')!
 const translation=guides.find(g=>g.path==='/guides/video-translation')!
 assert.equal(voice.tool,'/ai-studio')
 assert.equal(guideActionPath(voice),'/#desktop')
 assert(translation.related.some(path=>path===voice.path))
 assert(voice.related.some(path=>path===translation.path))
 const macOnly={zh:'仅 Mac',en:'Mac only',ja:'Mac限定'}
 try{for(const locale of ['zh','en','ja'] as const){
  setRenderLocale(locale)
  const facts=creationFacts.map(f=>t(f.label)+t(f.value)).join(' ')
  assert(facts.includes(macOnly[locale]))
  for(const term of ['Apple','macOS 14','WAV'])assert(facts.includes(term))
  const content=voice.sections.flatMap(s=>[s.heading,...s.paragraphs])
  for(const key of [voice.title,voice.summary,voice.heading,voice.description,voice.action,...content]){
   if(locale!=='zh')assert.notEqual(t(key),key)
  }
  for(const term of ['1.76','3.15','2.36','WAV','300'])assert(content.map(key=>t(key)).join(' ').includes(term))
  const index=llmsIndex()
  assert(index.includes(macOnly[locale]))
  assert(index.includes(t(voice.heading)+']('+SITE_URL+localizedPath(voice.path)+')'))
 }}finally{setRenderLocale('zh')}
})
