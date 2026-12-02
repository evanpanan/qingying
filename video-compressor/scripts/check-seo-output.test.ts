import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {seoRoutes,SITE_URL,languageAlternates,localizedSearchPage,pageSchema} from '../src/seo/routes'
import {guides,guideIndex} from '../src/seo/guides'
import {setRenderLocale,localizedPath,t,locales,languageTag,localeFromPath} from '../src/i18n/core'
const read=(file:string)=>readFileSync('dist/'+file,'utf8')
const escape=(text:string)=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
test('实际构建的39页：中英日正文、唯一元数据、双向语言地址与站点地图一致',()=>{
 const routes=[...seoRoutes,guideIndex,...guides],sitemap=read('sitemap.xml'),known=new Set(routes.flatMap(r=>locales.map(locale=>localizedPath(r.path,locale))))
 assert.equal((sitemap.match(/<loc>/g)||[]).length,39)
 try{for(const locale of locales){setRenderLocale(locale);for(const route of routes){
  const page=localizedSearchPage(route),html=read((page.path==='/'?'':page.path.slice(1)+'/')+'index.html')
  assert(html.includes(`lang="${languageTag(locale)}"`))
  assert.equal((html.match(/rel="canonical"/g)||[]).length,1)
  assert(html.includes(`rel="canonical" href="${SITE_URL+page.path}"`))
  assert(html.includes(`<title>${escape(page.title)}</title>`))
  assert.equal((html.match(/name="description"/g)||[]).length,1)
  assert(html.includes(`name="description" content="${escape(page.description)}"`))
  assert(html.includes(`property="og:url" content="${SITE_URL+page.path}"`))
  const schema=/<script type="application\/ld\+json" id="page-schema">([\s\S]*?)<\/script>/.exec(html)
  assert(schema);assert.deepEqual(JSON.parse(schema[1]),pageSchema(route))
  assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1)
  assert(!/<details\b/.test(html))
  for(const [lang,url] of Object.entries(languageAlternates(route.path))){assert(html.includes(`hreflang="${lang}" href="${url}"`));assert(sitemap.includes(`hreflang="${lang}" href="${url}"`))}
  assert(sitemap.includes(`<loc>${SITE_URL+page.path}</loc>`))
  if('steps' in route&&route.path!=='/'&&'summary' in route){assert(html.includes(escape(t(route.summary))));for(const step of route.steps)assert(html.includes(escape(t(step))))}
  for(const [,href] of html.matchAll(/href="(\/[^"?#]*)(?:[?#][^"]*)?"/g)){
   if(href.includes('.')||href.startsWith('/assets/')||href==='/privacy'||href==='/en/privacy'||href==='/ja/privacy')continue
   assert.equal(localeFromPath(href),locale,`wrong-language link ${href} on ${page.path}`)
   assert(known.has(href),`unrecognized internal link ${href} on ${page.path}`)
  }
 }}}finally{setRenderLocale('zh')}
 const zh=read('sitemap-zh.xml');assert.equal((zh.match(/<loc>/g)||[]).length,13);assert(!zh.includes(SITE_URL+'/en'))
 assert.equal(read('urls-zh.txt').trim().split('\n').length,13)
})
