import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {seoRoutes,SITE_URL,languageAlternates,localizedSearchPage} from '../src/seo/routes'
import {guides,guideIndex} from '../src/seo/guides'
import {locales,localizedPath,setRenderLocale} from '../src/i18n/core'
const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'))

test('canonical language URLs stay stable for first visits and saved preferences, without crawler-specific exceptions',()=>{
 assert.equal(config.cleanUrls,true)
 assert.equal(config.trailingSlash,false)
 // Every configured redirect is a domain migration. Neither headers, cookies nor
 // user-agent may redirect an explicitly addressed language page, including /.
 for(const rule of config.redirects){
  assert(rule.has?.some((condition:any)=>condition.type==='host'))
  assert(rule.has.every((condition:any)=>condition.type==='host'))
  assert.equal(rule.permanent,true)
  assert(rule.destination.startsWith(SITE_URL+'/'))
 }
})

test('all indexable routes and privacy pages migrate from both old hosts without changing path or AI mode',()=>{
 const routes=[...seoRoutes,guideIndex,...guides,{path:'/privacy'}]
 for(const locale of locales)for(const route of routes)for(const host of ['lightvid.app','qingying-rosy.vercel.app']){
  const path=localizedPath(route.path,locale)
  const rule=config.redirects.find((r:any)=>r.source===path&&r.has?.some((h:any)=>h.type==='host'&&h.value===host))
  assert(rule,host+path)
  assert.equal(rule.destination,SITE_URL+path)
 }
 // Query parameters are not captured or replaced by migration destinations.
 assert(!config.redirects.some((r:any)=>/[?#]/.test(r.source)||/[?#]/.test(r.destination)))
})

test('GSC AI mode examples canonicalize metadata, preserving each original language',()=>{
 try{for(const locale of locales){
  setRenderLocale(locale)
  const path=localizedPath('/ai-studio',locale)
  const route=localizedSearchPage({path:path+'?mode=clip',title:'AI 创作',description:'AI 创作'})
  assert.equal(route.path,path)
  assert.deepEqual(languageAlternates(path+'?mode=clip'),{'zh-CN':SITE_URL+'/ai-studio',en:SITE_URL+'/en/ai-studio',ja:SITE_URL+'/ja/ai-studio','x-default':SITE_URL+'/ai-studio'})
 }}finally{setRenderLocale('zh')}
})
