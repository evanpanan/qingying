// Read-only production smoke check; no browser scripts or analytics events run.
const origin='https://www.lightvid.app'
const issues=[]
let requests=0
const check=(condition,message)=>{if(!condition)issues.push(message)}
async function request(url,headers={}){
 for(let attempt=0;attempt<2;attempt++)try{
  requests++
  const response=await fetch(url,{redirect:'manual',headers,signal:AbortSignal.timeout(20000)})
  return {status:response.status,location:response.headers.get('location'),robots:response.headers.get('x-robots-tag')||'',body:await response.text()}
 }catch(error){if(attempt)throw error}
}
const attributes=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)=["']([^"']*)["']/g)].map(m=>[m[1],m[2]]))
const links=html=>[...html.matchAll(/<link\b[^>]*>/g)].map(m=>attributes(m[0]))
const expectedAlternates=path=>{const base=path.replace(/^\/(?:en|ja)(?=\/|$)/,'')||'/';return {'zh-CN':origin+base,en:origin+'/en'+(base==='/'?'':base),ja:origin+'/ja'+(base==='/'?'':base),'x-default':origin+base}}
async function page(url){
 const r=await request(url)
 check(r.status===200,`${url}: expected 200, got ${r.status} ${r.location||''}`)
 if(r.status!==200)return
 check(!/noindex/i.test(r.robots),`${url}: HTTP noindex`)
 const path=new URL(url).pathname,expectedLang=/^\/en(?:\/|$)/.test(path)?'en':/^\/ja(?:\/|$)/.test(path)?'ja':'zh-CN'
 check(/<html\b[^>]*lang=["']([^"']+)["']/.exec(r.body)?.[1]===expectedLang,`${url}: HTML language mismatch`)
 check(![...r.body.matchAll(/<meta\b[^>]*>/g)].map(m=>attributes(m[0])).some(m=>m.name==='robots'&&/noindex/i.test(m.content)),`${url}: HTML noindex`)
 const tags=links(r.body),canonical=tags.filter(l=>l.rel==='canonical')
 check(canonical.length===1&&canonical[0].href===url,`${url}: canonical mismatch`)
 for(const [lang,href]of Object.entries(expectedAlternates(new URL(url).pathname))){const matches=tags.filter(l=>l.rel==='alternate'&&l.hreflang===lang);check(matches.length===1&&matches[0].href===href,`${url}: ${lang} alternate mismatch`)}
}
const sitemap=await request(origin+'/sitemap.xml')
check(sitemap.status===200,'sitemap.xml must return 200')
const entries=[...sitemap.body.matchAll(/<url>([\s\S]*?)<\/url>/g)]
const urls=entries.map(m=>/<loc>(.*?)<\/loc>/.exec(m[1])?.[1])
check(urls.length>0&&new Set(urls).size===urls.length,'sitemap URLs must be nonempty and unique')
for(const entry of entries){const url=/<loc>(.*?)<\/loc>/.exec(entry[1])?.[1];if(!url)continue;check(url.startsWith(origin+'/')&&!/[?#]/.test(url),`noncanonical sitemap URL: ${url}`);for(const [lang,href]of Object.entries(expectedAlternates(new URL(url).pathname))){const matches=[...entry[1].matchAll(/<xhtml:link\b[^>]*>/g)].map(m=>attributes(m[0])).filter(l=>l.hreflang===lang);check(matches.length===1&&matches[0].href===href,`${url}: sitemap ${lang} alternate mismatch`)}}
let cursor=0
await Promise.all(Array.from({length:4},async()=>{while(cursor<urls.length){const url=urls[cursor++];if(url)try{await page(url)}catch(e){issues.push(`${url}: ${e.message}`)}}}))
for(const path of ['/','/en','/ja'])for(const headers of [{'Accept-Language':'en-US,en;q=0.9'},{'Accept-Language':'ja-JP,ja;q=0.9'},{Cookie:'lightvid-language=en'},{Cookie:'lightvid-language=ja'}]){const r=await request(origin+path,headers);check(r.status===200,`${path} with ${JSON.stringify(headers)}: ${r.status} ${r.location||''}`)}
for(const lang of ['','/en','/ja']){const url=origin+lang+'/ai-studio?mode=clip',r=await request(url);check(r.status===200,`${url}: unexpected redirect`);check(links(r.body).some(l=>l.rel==='canonical'&&l.href===origin+lang+'/ai-studio'),`${url}: query canonical mismatch`)}
for(const host of ['https://lightvid.app','https://qingying-rosy.vercel.app'])for(const path of ['/en/ai-studio?mode=clip','/ja/guides/compress-video-for-wechat']){const r=await request(host+path);check([301,308].includes(r.status)&&new URL(r.location,host).href===origin+path,`${host+path}: expected permanent domain migration, got ${r.status} ${r.location||''}`)}
for(const path of ['/sitemap-zh.xml','/robots.txt']){const r=await request(origin+path);check(r.status===200,`${path}: expected 200`);if(path==='/robots.txt')check(r.body.includes('Sitemap: '+origin+'/sitemap.xml'),'robots sitemap origin mismatch');else check([...r.body.matchAll(/<loc>(.*?)<\/loc>/g)].every(m=>m[1].startsWith(origin+'/')&&!m[1].startsWith(origin+'/en')&&!m[1].startsWith(origin+'/ja')),'Chinese sitemap contains wrong host or locale')}
console.log(JSON.stringify({origin,indexablePages:urls.length,requests,issues},null,2))
if(issues.length)process.exitCode=1
