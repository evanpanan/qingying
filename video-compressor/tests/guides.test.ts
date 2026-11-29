import test from 'node:test'
import assert from 'node:assert/strict'
import {guides,guideIndex,contentRouteForPath} from '../src/seo/guides'
import {pageSchema,routeForPath} from '../src/seo/routes'
test('指南提供真实工具入口、不同内容和有效相关链接',()=>{
 assert.equal(contentRouteForPath('/guides'),guideIndex)
 assert.equal(contentRouteForPath('/guides/missing'),undefined)
 assert.equal(new Set(guides.map(x=>x.title)).size,guides.length)
 for(const guide of guides){assert(routeForPath(guide.tool));assert(guide.sections.length>=4);assert.equal(contentRouteForPath(guide.path+'/'),guide);assert(guide.related.every(path=>guides.some(x=>x.path===path)));assert.equal(pageSchema(guide).url,'https://www.lightvid.app'+guide.path)}
})
