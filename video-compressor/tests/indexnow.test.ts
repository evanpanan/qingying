import test from 'node:test'
import assert from 'node:assert/strict'
import {indexNowPayload,submitIndexNow,isProductionWebsiteUpdate} from '../scripts/indexnow.mjs'
const config={host:'www.lightvid.app',key:'1234567890abcdef1234567890abcdef'}
const xml='<urlset><url><loc>https://www.lightvid.app/guides</loc></url><url><loc>https://www.lightvid.app/en/guides</loc></url></urlset>'
test('IndexNow only accepts canonical owned pages and deduplicates URLs',()=>{
 assert.equal(indexNowPayload(config,xml+xml).urlList.length,2)
 for(const url of ['https://example.com/guides','http://www.lightvid.app/guides','https://www.lightvid.app/api/parse','https://www.lightvid.app/guides?url=private','https://www.lightvid.app/en#download'])assert.throws(()=>indexNowPayload(config,`<loc>${url}</loc>`))
 assert.throws(()=>indexNowPayload(config,'<urlset/>'))
 assert.throws(()=>indexNowPayload({...config,host:'example.com'},xml))
})
test('Automatic notification ignores previews, old deployments, failures and unrelated commits',()=>{
 const event={context:'Vercel',state:'success',sha:'current'},files=[{filename:'video-compressor/src/seo/guides.ts'}]
 assert(isProductionWebsiteUpdate(event,'current',files))
 assert(isProductionWebsiteUpdate({...event,context:'Vercel – qingying'},'current',files))
 assert(!isProductionWebsiteUpdate({...event,context:'Vercel – lightvid-transcription'},'current',files))
 assert(!isProductionWebsiteUpdate({...event,context:'Vercel – qingying-preview'},'current',files))
 assert(!isProductionWebsiteUpdate(event,'newer',files))
 assert(!isProductionWebsiteUpdate({...event,state:'pending'},'current',files))
 assert(!isProductionWebsiteUpdate({...event,context:'Other service'},'current',files))
 assert(!isProductionWebsiteUpdate(event,'current',[{filename:'video-compressor/src-tauri/src/main.rs'}]))
 assert(!isProductionWebsiteUpdate(event,'current',[{filename:'video-compressor/SEO-OPERATIONS.md'}]))
})
test('IndexNow verifies published ownership before sending; rejected submissions fail visibly',async()=>{
 let posts=0
 const request=async(url:string,options:any={})=>{if(options.method==='POST'){posts++;return new Response('',{status:202})}return new Response(url.endsWith('sitemap.xml')?xml:config.key)}
 assert.deepEqual(await submitIndexNow(config,{request,dryRun:true}),{dryRun:true,urls:2});assert.equal(posts,0)
 assert.equal((await submitIndexNow(config,{request})).status,202);assert.equal(posts,1)
 await assert.rejects(submitIndexNow(config,{request:async(url:string)=>new Response(url.endsWith('sitemap.xml')?xml:'wrong key')}),/ownership/)
 await assert.rejects(submitIndexNow(config,{request:async(url:string,options:any={})=>options.method==='POST'?new Response('invalid',{status:422}):request(url,options)}),/422/)
})
