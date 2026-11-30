import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {seoRoutes,SITE_URL,pageSchema,localizedSearchPage,languageAlternates,type SearchPage} from '../src/seo/routes'
import {guides,guideIndex} from '../src/seo/guides'
import {GuideArticle,GuideIndex,GuideCards} from '../src/seo/GuidePages'
import {HomeIntro,ToolIntro,ToolHelp,SeoLinks,Privacy} from '../src/seo/SeoContent'
import {setRenderLocale,localizedPath,type Locale} from '../src/i18n/core'
if(!process.env.TAURI_ENV_PLATFORM){
 const template=readFileSync('dist/index.html','utf8')
 const escape=(text:string)=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 function output(route:SearchPage,body:React.ReactNode,language:Locale){
  const image=language==='en'?'social-card-en.png':'social-card.png'
  const page=localizedSearchPage(route),head=`<link rel="canonical" href="${SITE_URL+page.path}"/>${Object.entries(languageAlternates(route.path)).map(([lang,url])=>`<link rel="alternate" hreflang="${lang}" href="${url}"/>`).join('')}<meta name="robots" content="index,follow,max-image-preview:large"/><meta property="og:type" content="${route.path.startsWith('/guides/')?'article':'website'}"/><meta property="og:site_name" content="LightVid"/><meta property="og:locale" content="${language==='en'?'en_US':'zh_CN'}"/><meta property="og:title" content="${escape(page.title)}"/><meta property="og:description" content="${escape(page.description)}"/><meta property="og:url" content="${SITE_URL+page.path}"/><meta property="og:image" content="${SITE_URL}/${image}"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${escape(page.title)}"/><meta name="twitter:description" content="${escape(page.description)}"/><meta name="twitter:image" content="${SITE_URL}/${image}"/><script type="application/ld+json" id="page-schema">${JSON.stringify(pageSchema(route)).replaceAll('<','\\u003c')}</script>`
  const html=template.replace('<html lang="zh-CN">',`<html lang="${language==='en'?'en':'zh-CN'}">`).replace(/<title>.*?<\/title>/s,`<title>${escape(page.title)}</title>`).replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?\s*>/s,`<meta name="description" content="${escape(page.description)}"/>`).replace('</head>',head+'</head>').replace('<div id="root"></div>',`<div id="root">${renderToStaticMarkup(body)}</div>`)
  const directory=resolve('dist',page.path.slice(1));mkdirSync(directory,{recursive:true});writeFileSync(resolve(directory,'index.html'),html)
 }
 for(const language of ['zh','en'] as const){
  setRenderLocale(language)
  for(const route of seoRoutes)output(route,<div className="studio">{route.path==='/'?<><HomeIntro/><GuideCards/></>:<ToolIntro route={route}/>} {route.path==='/'?<footer className="studio-footer"><SeoLinks variant="footer"/></footer>:<><ToolHelp route={route}/><SeoLinks/></>}</div>,language)
  for(const route of [guideIndex,...guides])output(route,<div className="studio">{'sections' in route?<GuideArticle guide={route}/>:<GuideIndex/>}<SeoLinks/></div>,language)
  output({path:'/privacy',title:'隐私说明 - 轻影 LightVid',description:'了解轻影如何处理视频、记录与匿名统计。'},<Privacy/>,language)
  const path=localizedPath('/404');const dir=resolve('dist',path.slice(1));mkdirSync(dir,{recursive:true});const error=`<!doctype html><html lang="${language==='en'?'en':'zh-CN'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${language==='en'?'Page not found — LightVid':'页面不存在 - 轻影'}</title><body style="font:18px system-ui;padding:10%;background:#f7f6f2"><h1>${language==='en'?'This page does not exist':'这个页面不存在'}</h1><a href="${localizedPath('/')}">${language==='en'?'Back to LightVid':'返回轻影首页'}</a></body></html>`;writeFileSync(resolve(dir,'index.html'),error);if(language==='zh')writeFileSync('dist/404.html',error)
 }
 const urls=[...seoRoutes,guideIndex,...guides]
 writeFileSync('dist/robots.txt',`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /downloads/\nSitemap: ${SITE_URL}/sitemap.xml\n`)
 writeFileSync('dist/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${(['zh','en'] as const).flatMap(language=>urls.map(route=>`<url><loc>${SITE_URL+localizedPath(route.path,language)}</loc>${Object.entries(languageAlternates(route.path)).map(([lang,url])=>`<xhtml:link rel="alternate" hreflang="${lang}" href="${url}"/>`).join('')}${'updatedAt' in route?`<lastmod>${route.updatedAt}</lastmod>`:''}</url>`)).join('')}</urlset>\n`)
 setRenderLocale('zh');console.log(`SEO: generated ${urls.length*2} indexable pages and bilingual privacy pages.`)
}
