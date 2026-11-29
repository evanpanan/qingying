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
