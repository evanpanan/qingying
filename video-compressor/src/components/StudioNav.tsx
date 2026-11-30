import LanguageSwitch from '../i18n/LanguageSwitch'
import {localizedPath,t,uiLabel} from '../i18n/core'
import { ArrowDown, ArrowRightLeft, Play, Monitor, Eraser } from 'lucide-react';
import type { Page } from '../types';
import { routeForPage } from '../seo/routes';
const links = [
    { page: 'download' as Page, name: '视频下载', icon: ArrowDown },
    { page: 'cleanup' as Page, name: '画面修复', icon: Eraser },
    { page: 'convert' as Page, name: '格式转换', icon: ArrowRightLeft },
    { page: 'compress' as Page, name: '视频压缩', icon: Play },
];
export default function StudioNav({ page, onNavigate }: {
    page: Page;
    onNavigate: (page: Page) => void;
}) {
    return <header className="studio-nav"><div className="nav-inner">
    <a href={localizedPath("/")} className="brand" aria-label={t("轻影首页")} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return; e.preventDefault(); onNavigate('home'); }}><span className="brand-symbol"><svg viewBox="0 0 48 48" width="35" height="35" aria-hidden="true"><use href={localizedPath("/lightvid.svg?v=2#brand-mark")}/></svg></span><strong>{t("轻影")}<span>LIGHTVID</span></strong></a>
    <nav aria-label={t("主导航")} data-current={Math.max(0, links.findIndex(link => link.page === (page === 'transcribe' ? 'download' : page)))}><span className="nav-glider" aria-hidden="true"/>{links.map((link) => <a href={localizedPath(routeForPage(link.page))} key={link.page} className={page === link.page || ((page === 'home' || page === 'transcribe') && link.page === 'download') ? 'active' : ''} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return; e.preventDefault(); onNavigate(link.page); }} aria-current={page === link.page || ((page === 'home' || page === 'transcribe') && link.page === 'download') ? 'page' : undefined}><link.icon size={15}/><span>{uiLabel(link.name)}</span></a>)}</nav>
    <LanguageSwitch/><a href={localizedPath("/#desktop")} className="nav-desktop" onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return; e.preventDefault(); onNavigate('home'); window.setTimeout(() => document.getElementById('desktop')?.scrollIntoView({ behavior: 'smooth' }), 100); }}><Monitor size={16}/><span>{t("桌面版")}</span></a>
  </div></header>;
}
