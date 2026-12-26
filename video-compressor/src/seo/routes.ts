import {t,localizedPath,basePath,getLocale,languageTag,ogLocale} from '../i18n/core'
import {creationFacts} from './creation-content'
import type { Page } from '../types'
export const SITE_URL = 'https://www.lightvid.app'
export const seoRoutes = [
  {path:'/',page:'home',label:'轻影首页',title:'轻影 LightVid｜免费视频下载、视频压缩与 AI 创作',description:'轻影支持免费视频下载、视频转文字、压缩、格式转换、英文配音和智能切片。支持网页版、Windows x64 和 Apple Silicon Mac。Mac 版还可在本机复刻授权音色并导出 WAV。',heading:'轻影，让视频处理轻一点。',summary:'粘贴链接保存视频或提取文案；修复、转换和压缩，一处完成。',steps:['粘贴视频分享链接。','选择保存视频、MP3 音频或提取文案。','需要处理大文件时，下载 Windows 或 Mac 桌面版。'],note:'视频处理会保留原文件。请只处理你拥有或获授权的内容。'},
  {path:'/video-downloader',page:'download',label:'视频下载',title:'免费视频下载｜抖音视频下载、小红书与B站 - 轻影',description:'免费视频下载工具，支持抖音、小红书、B站、YouTube 等公开作品链接解析，保存视频或 MP3 音频。网页即用，部分作品受登录、地区和平台限制。',heading:'视频下载，也能只存音频。',summary:'粘贴链接，解析后选择视频或 MP3。',steps:['复制公开作品的链接或完整分享文案。','点击“解析链接”，选择清晰度或 MP3 音频。','保存文件；多个下载任务会自动排队。'],note:'部分作品受登录、地区或平台限制，可能无法解析。'},
  {path:'/video-to-text',page:'download',label:'视频提取文案',title:'视频转文字｜免费提取视频文案、导出 TXT 与 SRT - 轻影',description:'粘贴视频链接或选择本地文件，提取口播文案，复制全文或导出 TXT。有时间戳时可导出 SRT 字幕。网页语音识别限 60 秒、200 MB，长视频可用 Mac 版。',heading:'视频转文字，从链接开始。',summary:'粘贴分享链接，点击“提取文案”。结果可以复制或导出。',steps:['粘贴视频链接或完整分享文案。','选择语音语言，点击“提取文案”。','识别结果逐段出现，完成后复制或导出。'],note:'提取的是视频中说出的内容，不是分享标题。网页语音任务限 60 秒、200 MB；长视频请使用桌面版。首次使用需要准备语音模型。'},
  {path:'/video-repair',page:'cleanup',label:'画面修复',title:'视频去字幕、去水印与高清增强工具 - 轻影',description:'使用轻影框选视频中需要去除的字幕或水印，预览修补效果并导出副本。还支持高清增强、英文字幕和英文配音，保留原文件。',heading:'视频去字幕与水印',summary:'选视频、框选需要去除的内容，先预览，再导出。',steps:['选择视频和“去除内容”。','框选字幕或水印；有选区的内容都会处理。','预览效果，确认后导出视频副本。'],note:'复杂背景可能留下修补痕迹。高清增强、英文字幕与配音可在同一工作区选择；桌面版提供本机 AI 修复。'},
  {path:'/video-converter',page:'convert',label:'视频格式转换',title:'免费视频格式转换｜MOV 转 MP4、视频转 MP3 - 轻影',description:'免费视频格式转换工具，支持 MOV 转 MP4、MKV 转 MP4及视频转 MP3。浏览器本地转换，保留原文件，也可使用 Mac 桌面版处理大文件。',heading:'视频格式转换',summary:'选择本地视频，指定输出格式，保存转换后的文件。',steps:['选择或拖入视频文件。','选择 MP4、MOV、MKV、WebM 或 MP3 等目标格式。','开始转换，完成后保存或打开结果。'],note:'转换在本机完成。编码支持取决于输入文件，桌面版更适合大文件。'},
  {path:'/video-compressor',page:'compress',label:'视频压缩',title:'免费视频压缩｜在线减小视频大小 - 轻影',description:'免费视频压缩，视频在浏览器本地处理，无需上传。批量选择文件，调整画质和分辨率，比较压缩前后的大小。更换设置可从原视频重新压缩。',heading:'视频压缩',summary:'选择视频，调整压缩程度，保存更小的副本。',steps:['选择需要压缩的视频。','选择压缩程度和输出分辨率。','压缩完成后查看体积并保存文件。'],note:'更小的文件通常会损失一些画质，实际压缩幅度取决于原视频。'},
  {path:'/ai-studio',page:'create',label:'AI 创作',title:'AI 创作｜视频翻译、智能切片与 Mac 音色复刻 - 轻影',description:'将中文视频翻译成英文配音，或自动剪辑原声短片，不新增字幕。Mac 音色工作室支持复刻授权声音、文字转语音和 WAV 导出。',heading:'AI 创作',summary:'选择视频，一键生成英文配音或保留原声的短片。',steps:['选择本地视频，或从下载结果带入视频。','选择视频翻译或智能切片，点击生成。','预览并保存成片。'],note:'视频翻译首版支持中文转英文；网页版翻译限 60 秒、200 MB。'},
] as const
export type SeoRoute = typeof seoRoutes[number]
export const routeForPage = (page: Page): string => localizedPath(seoRoutes.find(route=>route.page===page)?.path ?? '/')
export function routeForPath(path: string): SeoRoute | undefined { return seoRoutes.find(route=>route.path===basePath(path)) }
export function pageForHash(hash: string): Page | undefined { const name=hash.replace(/^#/,'');return ['home','download','cleanup','convert','compress','transcribe','create'].includes(name)?name as Page:undefined }
export type SearchPage={path:string;title:string;description:string;updatedAt?:string}
export function updateMetadata(route: SearchPage) {
  route=localizedSearchPage(route)
  document.title=route.title
  const meta=(name:string,content:string,property=false)=>{const key=property?'property':'name';let element=document.querySelector<HTMLMetaElement>(`meta[${key}="${name}"]`);if(!element){element=document.createElement('meta');element.setAttribute(key,name);document.head.appendChild(element)}element.content=content}
  meta('description',route.description)
  for(const [language,url] of Object.entries(languageAlternates(route.path))){let link=document.querySelector<HTMLLinkElement>(`link[rel=alternate][hreflang="${language}"]`);if(!link){link=document.createElement('link');link.rel='alternate';link.hreflang=language;document.head.appendChild(link)}link.href=url}
  let canonical=document.querySelector<HTMLLinkElement>('link[rel="canonical"]');if(!canonical){canonical=document.createElement('link');canonical.rel='canonical';document.head.appendChild(canonical)}canonical.href=SITE_URL+route.path
  for(const [key,value] of Object.entries({'og:title':route.title,'og:description':route.description,'og:url':SITE_URL+route.path,'og:image':SITE_URL+(getLocale()!=='zh'?'/social-card-en.png':'/social-card.png')}))meta(key,value,true)
  meta('og:locale',ogLocale(getLocale()),true);meta('og:type',basePath(route.path).startsWith('/guides/')?'article':'website',true);meta('twitter:image',SITE_URL+(getLocale()!=='zh'?'/social-card-en.png':'/social-card.png'))
  meta('twitter:title',route.title);meta('twitter:description',route.description)
  let schema=document.getElementById('page-schema');if(!schema){schema=document.createElement('script');schema.id='page-schema';schema.setAttribute('type','application/ld+json');document.head.appendChild(schema)}schema.textContent=JSON.stringify(pageSchema(route))
}
export function localizedSearchPage(route:SearchPage):SearchPage{return {...route,path:localizedPath(route.path.split(/[?#]/)[0]),title:t(route.title),description:t(route.description)}}
export function languageAlternates(path:string){path=path.split(/[?#]/)[0];return {'zh-CN':SITE_URL+localizedPath(path,'zh'),en:SITE_URL+localizedPath(path,'en'),ja:SITE_URL+localizedPath(path,'ja'),'x-default':SITE_URL+localizedPath(path,'zh')}}
export function pageSchema(input:SearchPage){
 const route=localizedSearchPage(input),path=basePath(route.path),home=path==='/',article=path.startsWith('/guides/')
 const schema={ '@context':'https://schema.org','@type':home?'WebSite':article?'Article':'WebPage',name:route.title,url:SITE_URL+route.path,inLanguage:languageTag(getLocale()),description:route.description,...(home?{}:{isPartOf:{'@type':'WebSite',name:'LightVid',url:SITE_URL+localizedPath('/')}}) }
 if(path==='/video-compressor'||path==='/video-to-text'){
  const tool=routeForPath(path)!
  return {...schema,about:{'@type':'WebApplication',name:'LightVid · '+t(tool.label),url:schema.url,
   applicationCategory:'MultimediaApplication',operatingSystem:'Web',inLanguage:schema.inLanguage,
   description:schema.description,featureList:path==='/video-compressor'
    ?[t('画质预设'),t('输出分辨率'),t('重新压缩')]
    :[t('提取文案'),t('复制文案'),'TXT',t('SRT 字幕')]}}
 }
 if(!article)return path==='/ai-studio'?{...schema,about:{'@type':'SoftwareApplication',name:'LightVid AI Studio',url:SITE_URL+route.path,applicationCategory:'MultimediaApplication',operatingSystem:'Web, macOS',featureList:creationFacts.map(f=>t(f.label)+': '+t(f.value))}}:schema
 const heading=(input as SearchPage&{heading?:string}).heading??input.title
 const articleNode={...schema,'@id':SITE_URL+route.path+'#article',headline:t(heading),mainEntityOfPage:SITE_URL+route.path,publisher:{'@type':'Organization',name:'LightVid',url:SITE_URL},...(input.updatedAt?{dateModified:input.updatedAt}:{})}
 const breadcrumb={'@type':'BreadcrumbList','@id':SITE_URL+route.path+'#breadcrumb',itemListElement:[{name:t('轻影'),path:'/'},{name:t('使用指南'),path:'/guides'},{name:t(heading),path}].map((item,index)=>({'@type':'ListItem',position:index+1,name:item.name,item:SITE_URL+localizedPath(item.path)}))}
 return {'@context':'https://schema.org','@graph':[articleNode,breadcrumb]}
}
