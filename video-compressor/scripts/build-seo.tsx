import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'vite'
import react from '@vitejs/plugin-react'
import {llmsIndex} from '../src/seo/llms'
import {assertPrerenderedPage} from './prerender-check'
import {seoRoutes,SITE_URL,pageSchema,localizedSearchPage,languageAlternates,type SearchPage} from '../src/seo/routes'
import {guides,guideIndex} from '../src/seo/guides'
import {setRenderLocale,localizedPath,t,locales,languageTag,ogLocale,type Locale} from '../src/i18n/core'

type RenderPage=(path:string,locale:Locale)=>Promise<string>
const escape=(text:string)=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')

async function prerender(){
 const template=readFileSync('dist/index.html','utf8')
 if(!template.includes('<div id="root"></div>'))throw new Error('Prerender requires the fresh Vite client template')
 const scratchRoot=resolve('node_modules/.tmp');mkdirSync(scratchRoot,{recursive:true})
 const scratch=mkdtempSync(join(scratchRoot,'lightvid-ssr-'))
 try{
  // Use a separate build without the client asset-copy plugins. This strips CSS imports,
  // resolves lazy tool modules, and never writes server-only code into the public dist.
  await build({configFile:false,plugins:[react()],logLevel:'warn',ssr:{external:['react','react-dom','react-dom/static']},build:{ssr:resolve('scripts/seo-server-entry.tsx'),outDir:scratch,emptyOutDir:true,copyPublicDir:false,minify:false,rolldownOptions:{output:{entryFileNames:'entry.mjs'}}}})
  const {renderPage}=await import(pathToFileURL(join(scratch,'entry.mjs')).href) as {renderPage:RenderPage}
  const manifest=readClientManifest()
  async function output(route:SearchPage,language:Locale){
   setRenderLocale(language)
   const page=localizedSearchPage(route),body=await renderPage(route.path,language)
   assertPrerenderedPage(route.path,body)
   const tool=seoRoutes.find(item=>item.path===route.path&&item.path!=='/')
   if(tool)for(const copy of [tool.summary,...tool.steps]){
    if(!body.includes(escape(t(copy))))throw new Error(`Prerender ${language} ${route.path}: visible tool content missing`)
   }
   const image=language!=='zh'?'social-card-en.png':'social-card.png'
   const head=`<link rel="canonical" href="${SITE_URL+page.path}"/>${Object.entries(languageAlternates(route.path)).map(([lang,url])=>`<link rel="alternate" hreflang="${lang}" href="${url}"/>`).join('')}<meta name="robots" content="index,follow,max-image-preview:large"/><meta property="og:type" content="${route.path.startsWith('/guides/')?'article':'website'}"/><meta property="og:site_name" content="LightVid"/><meta property="og:locale" content="${ogLocale(language)}"/><meta property="og:title" content="${escape(page.title)}"/><meta property="og:description" content="${escape(page.description)}"/><meta property="og:url" content="${SITE_URL+page.path}"/><meta property="og:image" content="${SITE_URL}/${image}"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${escape(page.title)}"/><meta name="twitter:description" content="${escape(page.description)}"/><meta name="twitter:image" content="${SITE_URL}/${image}"/><script type="application/ld+json" id="page-schema">${JSON.stringify(pageSchema(route)).replaceAll('<','\\u003c')}</script>`
   const css=routeStyles(route.path,manifest,template)
   const html=template.replace('<html lang="zh-CN">',`<html lang="${languageTag(language)}">`).replace(/<title>.*?<\/title>/s,`<title>${escape(page.title)}</title>`).replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?\s*>/s,`<meta name="description" content="${escape(page.description)}"/>`).replace('</head>',head+css+'</head>').replace('<div id="root"></div>',`<div id="root" data-prerendered="true" data-route="${escape(route.path)}" data-locale="${language}">${body}</div>`)
   const directory=resolve('dist',page.path.slice(1));mkdirSync(directory,{recursive:true});writeFileSync(resolve(directory,'index.html'),html)
  }
  for(const language of locales){
   for(const route of [...seoRoutes,guideIndex,...guides])await output(route,language)
   await output({path:'/privacy',title:'隐私说明 - 轻影 LightVid',description:'了解轻影如何处理视频、记录与匿名统计。'},language)
   setRenderLocale(language)
   const path=localizedPath('/404'),directory=resolve('dist',path.slice(1));mkdirSync(directory,{recursive:true})
   const error=`<!doctype html><html lang="${languageTag(language)}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${language==='ja'?'ページが見つかりません — LightVid':language==='en'?'Page not found — LightVid':'页面不存在 - 轻影'}</title><body style="font:18px system-ui;padding:10%;background:#f7f6f2"><h1>${language==='ja'?'ページが見つかりません':language==='en'?'This page does not exist':'这个页面不存在'}</h1><a href="${localizedPath('/')}">${language==='ja'?'LightVidに戻る':language==='en'?'Back to LightVid':'返回轻影首页'}</a></body></html>`
   const llmsDirectory=resolve('dist',localizedPath('/').slice(1));mkdirSync(llmsDirectory,{recursive:true});writeFileSync(resolve(llmsDirectory,'llms.txt'),llmsIndex())
   writeFileSync(resolve(directory,'index.html'),error);if(language==='zh')writeFileSync('dist/404.html',error)
  }
  const urls=[...seoRoutes,guideIndex,...guides]
  // Flat Chinese resources for Baidu/Sogou consoles; no new keyword landing pages.
  writeFileSync('dist/sitemap-zh.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(route=>`<url><loc>${SITE_URL+route.path}</loc>${'updatedAt' in route?`<lastmod>${route.updatedAt}</lastmod>`:''}</url>`).join('')}</urlset>\n`)
  writeFileSync('dist/urls-zh.txt',urls.map(route=>SITE_URL+route.path).join('\n')+'\n')
  writeFileSync('dist/robots.txt',`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /downloads/\nSitemap: ${SITE_URL}/sitemap.xml\n`)
  writeFileSync('dist/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${(locales).flatMap(language=>urls.map(route=>`<url><loc>${SITE_URL+localizedPath(route.path,language)}</loc>${Object.entries(languageAlternates(route.path)).map(([lang,url])=>`<xhtml:link rel="alternate" hreflang="${lang}" href="${url}"/>`).join('')}${'updatedAt' in route?`<lastmod>${route.updatedAt}</lastmod>`:''}</url>`)).join('')}</urlset>\n`)
  setRenderLocale('zh');console.log(`SEO: prerendered ${urls.length*locales.length} real application pages and localized privacy pages.`)
 }finally{rmSync(scratch,{recursive:true,force:true})}
}

interface ManifestChunk{file:string;css?:string[];imports?:string[];src?:string;isEntry?:boolean}
type Manifest=Record<string,ManifestChunk>
function readClientManifest():Manifest{
 const file='dist/.vite/manifest.json'
 try{return JSON.parse(readFileSync(file,'utf8')) as Manifest}catch(error){throw new Error('Prerender requires build.manifest: true in the client Vite build',{cause:error})}
}

function routeStyles(path:string,manifest:Manifest,template:string):string{
 const sources=path==='/'||path==='/video-downloader'||path==='/video-to-text'?['src/pages/Landing.tsx']:path==='/video-repair'?['src/pages/Cleanup.tsx']:path==='/video-converter'?['src/pages/Convert.tsx']:path==='/video-compressor'?['src/components/Compressor.tsx']:path==='/ai-studio'?['src/components/AutoRemix.tsx']:[]
 const css=new Set<string>(),seen=new Set<string>()
 const visit=(key:string)=>{if(seen.has(key))return;seen.add(key);const chunk=manifest[key];if(!chunk)return;for(const dependency of chunk.imports??[])visit(dependency);for(const file of chunk.css??[])css.add(file)}
 for(const source of sources)visit(source)
 return [...css].filter(file=>!template.includes(`href="/${file}"`)).map(file=>`<link rel="stylesheet" href="/${file}"/>`).join('')
}

if(!process.env.TAURI_ENV_PLATFORM)await prerender()
