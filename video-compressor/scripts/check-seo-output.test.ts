import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {seoRoutes,SITE_URL,languageAlternates,localizedSearchPage,pageSchema} from '../src/seo/routes'
import {guides,guideIndex} from '../src/seo/guides'
import {setRenderLocale,localizedPath,t,locales,languageTag,localeFromPath} from '../src/i18n/core'
const read=(file:string)=>readFileSync('dist/'+file,'utf8')
const escape=(text:string)=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
test('实际构建的全部路由：中英日正文、唯一元数据、双向语言地址与站点地图一致',()=>{
 const routes=[...seoRoutes,guideIndex,...guides],sitemap=read('sitemap.xml'),known=new Set(routes.flatMap(r=>locales.map(locale=>localizedPath(r.path,locale))))
 const entries=[...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m=>m[1])
 const byUrl=new Map(entries.map(entry=>[/<loc>(.*?)<\/loc>/.exec(entry)?.[1],entry]))
 assert.equal(known.size,routes.length*locales.length)
 assert.equal(entries.length,byUrl.size,'duplicate sitemap entry')
 assert.deepEqual(new Set(byUrl.keys()),new Set([...known].map(path=>SITE_URL+path)))
 for(const locale of locales)assert(known.has(localizedPath('/ai-studio',locale)))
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
  assert(html.includes('name="robots" content="index,follow,max-image-preview:large"'))
  const entry=byUrl.get(SITE_URL+page.path)!
  const alternates=Object.entries(languageAlternates(route.path))
  for(const source of [html,entry]){
   assert.equal((source.match(/hreflang=/g)||[]).length,alternates.length,page.path)
   for(const [lang,url] of alternates){
    assert(source.includes(`rel="alternate" hreflang="${lang}" href="${url}"`),page.path+' '+lang)
    assert(byUrl.has(url))
   }
  }
  if('steps' in route&&route.path!=='/'&&'summary' in route){assert(html.includes(escape(t(route.summary))));for(const step of route.steps)assert(html.includes(escape(t(step))))}
  for(const [,href] of html.matchAll(/href="(\/[^"?#]*)(?:[?#][^"]*)?"/g)){
   if(href.includes('.')||href.startsWith('/assets/')||href==='/privacy'||href==='/en/privacy'||href==='/ja/privacy')continue
   assert.equal(localeFromPath(href),locale,`wrong-language link ${href} on ${page.path}`)
   assert(known.has(href),`unrecognized internal link ${href} on ${page.path}`)
  }
 }}}finally{setRenderLocale('zh')}
 const chinese=routes.map(r=>SITE_URL+r.path).sort()
 assert.deepEqual([...read('sitemap-zh.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]).sort(),chinese)
 assert.deepEqual(read('urls-zh.txt').trim().split('\n').sort(),chinese)
 assert.deepEqual(read('robots.txt').match(/^Sitemap: .*$/gm),['Sitemap: '+SITE_URL+'/sitemap.xml'])
})

test('published localized AI facts and guide links match llms.txt',async()=>{
 const {llmsIndex}=await import('../src/seo/llms')
 const {creationFacts}=await import('../src/seo/creation-content')
 try{for(const locale of locales){
  setRenderLocale(locale)
  const root=localizedPath('/').slice(1)
  assert.equal(read((root?root+'/':'')+'llms.txt'),llmsIndex())
  const html=(path:string)=>read(localizedPath(path).slice(1)+'/index.html')
  const studio=html('/ai-studio').split('</head>').at(-1)!
  for(const fact of creationFacts)assert(studio.includes('<dd>'+escape(t(fact.value))+'</dd>'))
  const path='/guides/voice-cloning'
  for(const source of [studio,html('/guides'),html('/guides/video-translation')]){
   assert(source.includes('href="'+localizedPath(path)+'"'))
  }
  assert(html(path).includes('href="'+localizedPath('/#desktop')+'"'))
 }}finally{setRenderLocale('zh')}
})

test('size guide, translation and transcript are linked without adding controls to the tools',()=>{
 const sizePath='/guides/compress-video-to-mb'
 const size=guides.find(g=>g.path===sizePath)!
 try{for(const locale of locales){
  setRenderLocale(locale)
  const html=(path:string)=>read(localizedPath(path).slice(1)+'/index.html')
  const link=(from:string,to:string)=>html(from).includes('href="'+localizedPath(to)+'"')
  const index=read((locale==='zh'?'':locale+'/')+'llms.txt')
  for(const path of ['/guides','/guides/compress-video','/guides/compress-video-for-wechat']){
   assert(link(path,sizePath),path)
  }
  for(const path of ['/video-compressor','/video-converter'])assert(!link(path,sizePath))
  assert(link(sizePath,'/video-compressor'))
  assert(link('/guides/video-to-text','/guides/video-translation'))
  assert(link('/guides/remove-video-subtitles','/guides/video-translation'))
  assert(link('/guides/video-translation','/guides/voice-cloning'))
  assert(link('/guides/video-to-text','/guides/ai-video-clips'))
  assert(index.includes(SITE_URL+localizedPath(size.path)+'): '+t(size.summary)))
  for(const key of [size.heading,size.title,size.description,size.summary,...size.sections.flatMap(s=>[s.heading,...s.paragraphs])]){
   if(locale!=='zh')assert.notEqual(t(key),key)
   assert(html(sizePath).includes(escape(t(key))))
  }
  for(const path of ['/video-compressor','/video-to-text']){
   const schema=JSON.parse(/id="page-schema">([\s\S]*?)<\/script>/.exec(html(path))![1])
   assert.equal(schema.about['@type'],'WebApplication')
   assert.equal(schema.about.url,SITE_URL+localizedPath(path))
   assert.equal(schema.about.inLanguage,languageTag(locale))
   assert(!schema.about.aggregateRating&&!schema.about.review)
  }
 }}finally{setRenderLocale('zh')}
})

test('all localized desktop download sections link directly to both Mac and Windows installer formats',()=>{
 const {version}=JSON.parse(readFileSync(new URL('./windows-release.json',import.meta.url),'utf8'))
 for(const locale of locales){
  const path=localizedPath('/',locale)
  const html=read(path==='/'?'index.html':path.slice(1)+'/index.html')
  const installers=html.split('id="desktop"')[1]?.split('class="release-summary"')[0]??''
  const links=[...installers.matchAll(/href="(https:\/\/github.com\/evanpanan\/qingying\/releases\/download\/[^"]+)"/g)].map(x=>x[1])
  assert.equal(links.length,4)
  for(const name of ['LightVid_'+version+'_x64-setup.exe','LightVid_'+version+'_x64.msi']){
   assert(links.includes('https://github.com/evanpanan/qingying/releases/download/v'+version+'/'+name))
  }
  assert(links.some(l=>l.endsWith('.dmg'))&&links.some(l=>l.endsWith('.pkg')))
 }
})
