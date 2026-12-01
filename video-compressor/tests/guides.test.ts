import test from 'node:test'
import assert from 'node:assert/strict'
import {guides,guideIndex,contentRouteForPath} from '../src/seo/guides'
import {pageSchema,routeForPath} from '../src/seo/routes'
test('指南提供真实工具入口、不同内容和有效相关链接',()=>{
 assert.equal(contentRouteForPath('/guides'),guideIndex)
 assert.equal(contentRouteForPath('/guides/missing'),undefined)
 assert.equal(new Set(guides.map(x=>x.title)).size,guides.length)
 for(const guide of guides){assert(routeForPath(guide.tool));assert(guide.sections.length>=4);assert.equal(contentRouteForPath(guide.path+'/'),guide);assert(guide.related.every(path=>guides.some(x=>x.path===path)));assert.equal((pageSchema(guide) as any)['@graph'].find((node:any)=>node['@type']==='Article').url,'https://www.lightvid.app'+guide.path)}
})

test('新场景指南分别承接格式、音频和去字幕，入口不会指向空功能',async()=>{
 const {guideForPath,guideActionPath}=await import('../src/seo/guides')
 const mov=guideForPath('/guides/mov-to-mp4')!,mp3=guideForPath('/guides/video-to-mp3')!,subtitles=guideForPath('/guides/remove-video-subtitles')!
 assert.equal(guideActionPath(mov),'/video-converter')
 assert.equal(guideActionPath(mp3),'/video-converter?format=mp3')
 assert.equal(guideActionPath(subtitles),'/video-repair')
 for(const guide of [mov,mp3,subtitles])assert.equal(guide.updatedAt,'2026-12-01')
})

test('所有指南正文和搜索描述均有英文内容',async()=>{
 const {setRenderLocale,t}=await import('../src/i18n/core')
 try{
  setRenderLocale('en')
  for(const key of [guideIndex.title,guideIndex.description,...guides.flatMap(guide=>[guide.title,guide.description,guide.heading,guide.summary,guide.action,...guide.sections.flatMap(section=>[section.heading,...section.paragraphs])])])assert(!/[\u3400-\u9fff]/.test(t(key)),key)
 }finally{setRenderLocale('zh')}
})
