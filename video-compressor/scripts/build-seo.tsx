import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {seoRoutes,SITE_URL,pageSchema} from '../src/seo/routes'
import {guides,guideIndex} from '../src/seo/guides'
import {GuideArticle,GuideIndex,GuideCards} from '../src/seo/GuidePages'
import {HomeIntro,ToolIntro,ToolHelp,SeoLinks,Privacy} from '../src/seo/SeoContent'
// Static content is also rendered visibly by the web app. No crawler-only copy.
if(!process.env.TAURI_ENV_PLATFORM){
 const template=readFileSync('dist/index.html','utf8')
 const escape=(text:string)=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 for(const route of seoRoutes){
  const head=`<link rel="canonical" href="${SITE_URL+route.path}"/><meta name="robots" content="index,follow,max-image-preview:large"/><meta property="og:type" content="website"/><meta property="og:site_name" content="轻影 LightVid"/><meta property="og:locale" content="zh_CN"/><meta property="og:title" content="${escape(route.title)}"/><meta property="og:description" content="${escape(route.description)}"/><meta property="og:url" content="${SITE_URL+route.path}"/><meta property="og:image:width" content="1200"/><meta property="og:image:height" content="630"/><meta name="twitter:image" content="${SITE_URL}/social-card.png"/><meta property="og:image" content="${SITE_URL}/social-card.png"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:title" content="${escape(route.title)}"/><meta name="twitter:description" content="${escape(route.description)}"/><script type="application/ld+json" id="page-schema">${JSON.stringify(pageSchema(route)).replaceAll('<','\\u003c')}</script>`
  const body=renderToStaticMarkup(<div className="studio">{route.path==='/'?<><HomeIntro/><GuideCards/></>:<ToolIntro route={route}/>}{route.path==='/'?<footer className="studio-footer"><SeoLinks variant="footer"/></footer>:<><ToolHelp route={route}/><SeoLinks/></>}</div>)
  const html=template.replace(/<title>.*?<\/title>/s,`<title>${escape(route.title)}</title>`).replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?\s*>/s,`<meta name="description" content="${escape(route.description)}"/>`).replace('</head>',head+'</head>').replace('<div id="root"></div>',`<div id="root">${body}</div>`)
  const directory=resolve('dist',route.path.slice(1));mkdirSync(directory,{recursive:true});writeFileSync(resolve(directory,'index.html'),html)
 }
 for(const route of [guideIndex,...guides]){
  const body=renderToStaticMarkup(<div className="studio">{'sections' in route?<GuideArticle guide={route}/>:<GuideIndex/>}<SeoLinks/></div>)
  const head=`<link rel="canonical" href="${SITE_URL+route.path}"/><meta name="robots" content="index,follow,max-image-preview:large"/><meta property="og:type" content="${'sections' in route?'article':'website'}"/><meta property="og:title" content="${escape(route.title)}"/><meta property="og:description" content="${escape(route.description)}"/><meta property="og:url" content="${SITE_URL+route.path}"/><meta property="og:image" content="${SITE_URL}/social-card.png"/><meta name="twitter:card" content="summary_large_image"/><script type="application/ld+json" id="page-schema">${JSON.stringify(pageSchema(route)).replaceAll('<','\\u003c')}</script>`
  const html=template.replace(/<title>.*?<\/title>/s,`<title>${escape(route.title)}</title>`).replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?\s*>/s,`<meta name="description" content="${escape(route.description)}"/>`).replace('</head>',head+'</head>').replace('<div id="root"></div>',`<div id="root">${body}</div>`)
  const directory=resolve('dist',route.path.slice(1));mkdirSync(directory,{recursive:true});writeFileSync(resolve(directory,'index.html'),html)
 }
 mkdirSync('dist/privacy',{recursive:true});writeFileSync('dist/privacy/index.html',template.replace(/<title>.*?<\/title>/s,'<title>隐私说明 - 轻影 LightVid</title>').replace('</head>',`<link rel="canonical" href="${SITE_URL}/privacy"/></head>`).replace('<div id="root"></div>',`<div id="root">${renderToStaticMarkup(<Privacy/>)}</div>`))
 writeFileSync('dist/robots.txt',`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /downloads/\nSitemap: ${SITE_URL}/sitemap.xml\n`)
 writeFileSync('dist/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...seoRoutes,guideIndex,...guides].map(route=>`<url><loc>${SITE_URL+route.path}</loc>${'updatedAt' in route?`<lastmod>${route.updatedAt}</lastmod>`:''}</url>`).join('')}</urlset>\n`)
 // A real 404, rather than serving the homepage for every unknown URL.
 writeFileSync('dist/404.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>页面不存在 - 轻影</title><body style="font:18px system-ui;padding:10%;background:#f7f6f2"><h1>这个页面不存在</h1><a href="/">返回轻影首页</a></body></html>`)
 console.log(`SEO: generated ${seoRoutes.length+guides.length+1} indexable pages, privacy page, sitemap, robots and 404.`)
}
