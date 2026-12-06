import './pages/landing-refresh.css'
import {t,basePath,localizedPath,syncLocaleFromPath} from './i18n/core'
import {useLocale} from './i18n/use-locale'
import { observeDesktopDownloadClicks } from './lib/product-analytics';
import { lazy, Suspense, useEffect, useState } from 'react';
import StudioNav from './components/StudioNav';
import { useDesktopLinks } from './lib/desktop';
import type { Page } from './types';
import { seoRoutes, routeForPage, routeForPath, pageForHash, updateMetadata } from './seo/routes';
import { ToolIntro, ToolHelp, SeoLinks, Privacy } from './seo/SeoContent';
import { contentRouteForPath, guideForPath } from './seo/guides';
import { GuideIndex, GuideArticle } from './seo/GuidePages';
import { startWebAnalytics } from './seo/analytics';
const Creation = lazy(() => import('./components/AutoRemix'));
const Landing = lazy(() => import('./pages/Landing'));
const Converter = lazy(() => import('./pages/Convert'));
const Transcript = lazy(() => import('./pages/Transcript'));
const Cleanup = lazy(() => import('./pages/Cleanup'));
const Compressor = lazy(() => import('./components/Compressor'));
function currentLocation(initialPath = '/', prerendered = false) {
    if (prerendered || typeof window === 'undefined') { const path=basePath(initialPath); return {page:routeForPath(path)?.page ?? 'home',path} as {page:Page;path:string}; }
    const legacy = pageForHash(window.location.hash);
    const path = basePath(legacy ? routeForPage(legacy) : window.location.pathname);
    return { page: legacy ?? routeForPath(path)?.page ?? 'home', path } as {
        page: Page;
        path: string;
    };
}
export default function WebApp({initialPath}:{initialPath?:string} = {}) {
    useDesktopLinks();
    const locale=useLocale();
    const [homeReturn, setHomeReturn] = useState(0);
    const [view, setView] = useState(() => currentLocation(initialPath,initialPath!==undefined));
    const { page, path } = view;
    const [visited, setVisited] = useState<Set<Page>>(() => new Set<Page>(contentRouteForPath(path) || path==='/privacy' ? [] : [page]));
    const route = routeForPath(path) ?? seoRoutes[0];
    const content = contentRouteForPath(path), guide = guideForPath(path);
    useEffect(() => {
        const handle = () => { syncLocaleFromPath(); const next = currentLocation(); setView(old => old.page===next.page && old.path===next.path ? old : next); if(!contentRouteForPath(next.path) && next.path!=='/privacy')setVisited(old => old.has(next.page) ? old : new Set([...old, next.page])); if(pageForHash(location.hash)==='create')window.scrollTo({top:0}); if (pageForHash(location.hash) && next.page !== 'transcribe')
            history.replaceState(null, '', localizedPath(next.path)); };
        handle();
        startWebAnalytics();
        const stopClicks = observeDesktopDownloadClicks();
        window.addEventListener('hashchange', handle);
        window.addEventListener('popstate', handle);
        // Footer links remain real crawlable links, but switching retains running tasks.
        const click = (event: MouseEvent) => { const link = (event.target as Element).closest?.('a'); if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download'))
            return; const url = new URL(link.href); if (url.origin !== location.origin || url.hash || (!routeForPath(url.pathname) && !contentRouteForPath(basePath(url.pathname)) && basePath(url.pathname) !== '/privacy'))
            return; event.preventDefault(); history.pushState(null, '', url.pathname+url.search); handle(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        document.addEventListener('click', click);
        return () => { stopClicks(); window.removeEventListener('hashchange', handle); window.removeEventListener('popstate', handle); document.removeEventListener('click', click); };
    }, []);
    useEffect(()=>{updateMetadata(path==='/privacy'?{path:'/privacy',title:'隐私说明 - 轻影 LightVid',description:'了解轻影如何处理视频、记录与匿名统计。'}:content??route)},[route,content,path,locale]);
    function navigate(next: Page) { if(next==='home')setHomeReturn(value=>value+1); const nextPath = routeForPage(next); history.pushState(null, '', next === 'transcribe' ? localizedPath('/')+'#transcribe' : nextPath); setView({ page: next, path: basePath(nextPath) }); setVisited(old => new Set([...old, next])); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    // Keep task components mounted while switching pages, including the shared link input.
    return <div className="studio web-app">
    <StudioNav page={page} onNavigate={navigate}/>
    <div hidden={path !== '/privacy'}>{path === '/privacy' && <Privacy />}</div>
    {content && <>{guide ? <GuideArticle guide={guide}/> : <GuideIndex />}<SeoLinks /></>}
    <div hidden={path === '/privacy' || Boolean(content)}>
      {!content && path!=='/privacy' && path !== '/' && page !== 'create' && <ToolIntro route={route}/>}
      {(visited.has('home') || visited.has('download')) && <div hidden={page !== 'home' && page !== 'download'}><Suspense fallback={null}><Landing homeReturn={homeReturn} compact={path !== '/'} intent={path === '/video-to-text' ? 'transcript' : 'download'} onNavigate={navigate}/></Suspense></div>}
      <div className={path !== '/' ? 'seo-tool' : ''}>
        <Suspense fallback={<div className="workspace-page" role="status">{t("正在打开工具…")}</div>}>
          {visited.has('create') && <div hidden={page !== 'create'}><Creation active={page === 'create'}/></div>}
          {visited.has('transcribe') && <div hidden={page !== 'transcribe'}><Transcript active={page === 'transcribe'} hideIntro={path!=='/'}/></div>}
          {visited.has('cleanup') && <div hidden={page !== 'cleanup'}><Cleanup hideIntro/></div>}
          {visited.has('convert') && <div hidden={page !== 'convert'}><Converter active={page === 'convert'} hideIntro/></div>}
          {visited.has('compress') && <div hidden={page !== 'compress'} className="legacy-tool"><Compressor active={page === 'compress'}/></div>}
        </Suspense>
      </div>
      {!content && path!=='/privacy' && path !== '/' && <><ToolHelp route={route}/><SeoLinks /></>}
    </div>
  </div>;
}
