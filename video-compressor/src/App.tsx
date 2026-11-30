import {observeDesktopDownloadClicks,initProductAnalytics} from './lib/product-analytics'
import { lazy, Suspense, useEffect, useState } from 'react'
import StudioNav from './components/StudioNav'
import Landing from './pages/Landing'
import { useDesktopLinks } from './lib/desktop'
import { isTauri } from './lib/env'
import DesktopApp from './components/DesktopApp'
import type { Page } from './types'
import {seoRoutes,routeForPage,routeForPath,pageForHash,updateMetadata} from './seo/routes'
import {ToolIntro,ToolHelp,SeoLinks,Privacy} from './seo/SeoContent'
import {contentRouteForPath,guideForPath} from './seo/guides'
import {GuideIndex,GuideArticle} from './seo/GuidePages'
import {startWebAnalytics} from './seo/analytics'

const Converter = lazy(() => import('./pages/Convert'))
const Transcript = lazy(() => import('./pages/Transcript'))
const Cleanup = lazy(() => import('./pages/Cleanup'))
const Compressor = lazy(() => import('./components/Compressor'))
function currentLocation() {
  const legacy=pageForHash(window.location.hash)
  const path=legacy?routeForPage(legacy):window.location.pathname.replace(/\/+$/,'')||'/'
  return {page:legacy??routeForPath(path)?.page??'home',path} as {page:Page;path:string}
}
function WebApp() {
  useDesktopLinks()
  const [view,setView]=useState(currentLocation)
  const {page,path}=view
  const [visited,setVisited]=useState<Set<Page>>(()=>new Set([page]))
  const route=routeForPath(path)??seoRoutes[0]
  const content=contentRouteForPath(path),guide=guideForPath(path)
  useEffect(()=>{
    const handle=()=>{const next=currentLocation();setView(next);setVisited(old=>new Set([...old,next.page]));if(pageForHash(location.hash)&&next.page!=='transcribe')history.replaceState(null,'',next.path)}
    handle();startWebAnalytics();const stopClicks=observeDesktopDownloadClicks()
    window.addEventListener('hashchange',handle);window.addEventListener('popstate',handle)
    // Footer links remain real crawlable links, but switching retains running tasks.
    const click=(event:MouseEvent)=>{const link=(event.target as Element).closest?.('a');if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target||link.hasAttribute('download'))return;const url=new URL(link.href);if(url.origin!==location.origin||url.hash||(!routeForPath(url.pathname)&&!contentRouteForPath(url.pathname)&&url.pathname!=='/privacy'))return;event.preventDefault();history.pushState(null,'',url.pathname);handle();window.scrollTo({top:0,behavior:'smooth'})}
    document.addEventListener('click',click)
    return()=>{stopClicks();window.removeEventListener('hashchange',handle);window.removeEventListener('popstate',handle);document.removeEventListener('click',click)}
  },[])
  useEffect(()=>{if(path==='/privacy'){document.title='隐私说明 - 轻影 LightVid';document.querySelector('link[rel="canonical"]')?.setAttribute('href','https://www.lightvid.app/privacy')}else updateMetadata(content??route)},[route,content,path])
  function navigate(next:Page){const nextPath=routeForPage(next);history.pushState(null,'',next==='transcribe'?'/#transcribe':nextPath);setView({page:next,path:nextPath});setVisited(old=>new Set([...old,next]));window.scrollTo({top:0,behavior:'smooth'})}
  // Keep task components mounted while switching pages, including the shared link input.
  return <div className="studio">
    <StudioNav page={page} onNavigate={navigate}/>
    <div hidden={path!=='/privacy'}>{path==='/privacy'&&<Privacy/>}</div>
    {content&&<>{guide?<GuideArticle guide={guide}/>:<GuideIndex/>}<SeoLinks/></>}
    <div hidden={path==='/privacy'||Boolean(content)}>
      {path!=='/'&&<ToolIntro route={route}/>}
      <div hidden={page!=='home'&&page!=='download'}><Landing compact={path!=='/'} intent={path==='/video-to-text'?'transcript':'download'} onNavigate={navigate}/></div>
      <div className={path!=='/'?'seo-tool':''}>
        <Suspense fallback={<div className="workspace-page" role="status">正在打开工具…</div>}>
          {visited.has('transcribe')&&<div hidden={page!=='transcribe'}><Transcript active={page==='transcribe'}/></div>}
          {visited.has('cleanup')&&<div hidden={page!=='cleanup'}><Cleanup/></div>}
          {visited.has('convert')&&<div hidden={page!=='convert'}><Converter active={page==='convert'}/></div>}
          {visited.has('compress')&&<div hidden={page!=='compress'} className="legacy-tool"><div className="page-intro"><span className="eyebrow">03 / COMPRESS</span><h1>更轻一点，<em>分享快一点。</em></h1><p>视频留在本机，原文件保持不变。</p></div><Compressor active={page==='compress'}/></div>}
        </Suspense>
      </div>
      {path!=='/'&&<><ToolHelp route={route}/><SeoLinks/></>}
    </div>
  </div>
}
export default function App(){useEffect(()=>{void initProductAnalytics()},[]);return isTauri()?<DesktopApp/>:<WebApp/>}
