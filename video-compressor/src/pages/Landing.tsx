import {t,uiLabel,localizedPath} from '../i18n/core'
import { useCallback, useState } from 'react';
import { ArrowDown, ArrowUpRight, X, Search, CodeXml } from 'lucide-react';
import DesktopTour from '../components/DesktopTour';
import DownloadTool from '../components/DownloadTool';
import ExperienceGallery from '../components/ExperienceGallery';
import NeedsGallery from '../components/NeedsGallery';
import ParticleWordmark from '../components/ParticleWordmark';
import HeroRibbon from '../components/HeroRibbon';
import PlatformCarousel from '../components/PlatformCarousel';
import FooterAppreciation from '../components/FooterAppreciation';
import { useMotionActivity } from '../lib/motion-activity';
import { useSurfaceMotion } from '../lib/surface-motion';
import { PLATFORMS, REPRESENTATIVE_PLATFORMS } from '../lib/media';
import type { Page } from '../types';
import { isTauri } from '../lib/env';
import release from '../../release-notes.json';
import { GuideCards } from '../seo/GuidePages';
import { SeoLinks } from '../seo/SeoContent';
const faq = [
    ['哪些网站可以下载？', '抖音、小红书、B站、YouTube 等公开作品，粘贴链接即可。'],
    ['在线版与桌面版有什么不同？', '桌面版适合大文件处理，支持 Windows x64 和 Apple Silicon Mac。网页语音与高清任务限 60 秒、200 MB。'],
    ['能同时下载多个视频吗？', '同时下载两个，其余自动排队。'],
    ['能转换成哪些格式？', 'MP4、MOV、MKV、WebM 和 MP3，原文件始终保留。'],
    ['能从链接提取文案吗？', '可以，在链接输入处点击“提取文案”，无需先保存视频。'],
    ['能单独下载 MP3 吗？', '可以，解析后选择「MP3 音频」。'],
    ['修复能恢复所有细节吗？', '先预览再导出。复杂背景可能留有修补痕迹。'],
    ['高清增强与 AI 超分有什么区别？', '自然增强降噪、锐化；AI 2×超分需要 macOS 26 和支持的 Apple Silicon 设备。'],
    ['换配音会保留背景音乐吗？', '目前会替换整个原音轨；只换字幕则保留原声音。'],
    ['下载失败怎么办？', '确认作品公开可访问，或使用桌面版重试。'],
];
export default function Landing({ onNavigate, compact = false, intent = 'download', homeReturn = 0 }: {
    intent?: 'download' | 'transcript';
    onNavigate: (page: Page) => void;
    compact?: boolean;
    homeReturn?: number;
}) {
    const [working, setWorking] = useState(false);
    const [dismissedHome, setDismissedHome] = useState(0);
    const workingChanged = useCallback((value: boolean) => setWorking(value), []);
    const [query, setQuery] = useState('');
    const [guidanceKey, setGuidanceKey] = useState(0);
    const { root: heroRef, active: heroActive } = useMotionActivity<HTMLElement>();
    const { root: footerRef, active: footerActive } = useMotionActivity<HTMLElement>();
    const surface = useSurfaceMotion();
    const guideToLink = useCallback(() => setGuidanceKey(value => value + 1), []);
    const filtered = PLATFORMS.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
    return <main className={compact ? "seo-landing" : undefined}>
    <section className="hero-stage" data-working={working && homeReturn <= dismissedHome} ref={heroRef} data-motion={heroActive ? 'running' : 'paused'}>
      {!compact && <div className="hero-copy reveal"><h1>{t("喜欢的视频，")}<br /><em>{t("留在你身边。")}</em></h1><HeroRibbon /></div>}
      <div className={compact ? "hero-tool" : "hero-tool reveal"} id="download-tool" onClickCapture={() => setDismissedHome(homeReturn)} onInputCapture={() => setDismissedHome(homeReturn)} onPointerMove={surface.onPointerMove} onPointerLeave={surface.onPointerLeave}><DownloadTool intent={intent} guidanceKey={guidanceKey} onWorkingChange={workingChanged}/></div>
    </section>
    {!compact && <>
    <ExperienceGallery onNavigate={onNavigate}/>
    <section className="platform-section" id="platforms"><div className="section-heading"><div><h2>{t("从这些地方，")}<em>{t("带走灵感。")}</em></h2></div><div className="platform-search"><Search size={15}/><label className="sr-only" htmlFor="platform-search">{t("搜索平台")}</label><input id="platform-search" placeholder={t("搜索平台")} value={query} onChange={(e) => setQuery(e.target.value)}/>{query ? <button className="icon-button" aria-label={t("清除平台搜索")} onClick={() => setQuery('')}><X size={14}/></button> : <span className="search-hint">⌕</span>}</div></div>

      {filtered.length > 0 && <PlatformCarousel items={query.trim() ? filtered : REPRESENTATIVE_PLATFORMS} searching={!!query.trim()} onChoose={guideToLink}/>}
      {!filtered.length && <p className="muted-note">{t("直接粘贴链接试试。")}</p>}
    </section>
    <NeedsGallery onNavigate={onNavigate}/>
    {!isTauri() && <section className="desktop-section" id="desktop"><div><h2>{t("更大的文件，")}<br /><em>{t("更从容地处理。")}</em></h2>
      <div className="platform-installers">
        <div>
          <a className="primary-button" href="https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_aarch64.pkg" download aria-label={t("下载 macOS 安装版")}><ArrowDown size={17}/>macOS</a>
          <small>Apple Silicon · PKG</small>
          <a className="installer-alt" href="https://github.com/evanpanan/qingying/releases/download/v1.31.0/_1.31.0_aarch64.dmg" download>{t("下载 DMG")}</a>
        </div>
        <div>
          <a className="primary-button" href="https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_x64-setup.exe" download aria-label={t("下载 Windows 安装版")}><ArrowDown size={17}/>Windows</a>
          <small>x64 · EXE</small>
          <a className="installer-alt" href="https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_x64.msi" download>{t("下载 MSI")}</a>
        </div>
      </div>
      <section className="release-summary"><h3>{t("Mac 版更新")} · v1.31.0 · <time dateTime="2026-12-24">2026-12-24</time></h3><ol>{release.items.map(item => <li key={item}>{uiLabel(item)}</li>)}</ol></section><a className="desktop-help-link" href="https://github.com/evanpanan/qingying#readme" target="_blank" rel="noopener noreferrer">{t("安装帮助")} ↗</a></div><DesktopTour /></section>}
    <section className="faq-section" aria-label={t("常见问题")}><div className="faq-heading"><h2>{t("常见问题")}</h2><a className="quiet-button" href={localizedPath('/guides')}>{t("使用指南")} →</a></div><div className="faq-grid">{faq.map(([question, answer]) => <article className="faq-item" key={question}><h3>{uiLabel(question)}</h3><p>{uiLabel(answer)}</p></article>)}</div></section>
    <GuideCards />
    <footer className="studio-footer" ref={footerRef} data-motion={footerActive ? 'running' : 'paused'}>
      <div className="footer-top"><div className="footer-brand"><ParticleWordmark /><div className="footer-tagline">{t("轻影 / 让好内容，留在身边。")}</div></div>
        <div className="footer-maker"><a className="author-card" href="https://x.com/Yep_Cooper" target="_blank" rel="noopener noreferrer" aria-label={t("访问作者 Cooper 的 X（推特）主页")}><span className="author-avatar"><img src="/cooper-avatar.jpg" alt={t("Cooper 的头像")} width={52} height={52} loading="lazy"/><span className="author-status" aria-hidden="true"/></span><span className="author-details"><strong>Cooper <span className="author-x">𝕏</span></strong><small>@Yep_Cooper</small></span><span className="author-arrow"><ArrowUpRight size={19}/></span></a><a className="footer-source" href="https://github.com/evanpanan/qingying" target="_blank" rel="noopener noreferrer"><CodeXml size={15}/>{t("查看开源代码")}<ArrowUpRight size={14}/></a></div>
      </div>
      <SeoLinks variant="footer"/>
      <div className="footer-bottom"><small>{t("© 2026 LightVid · 仅下载你拥有或获授权的内容")}</small><FooterAppreciation /><a href="#home" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>{t("回到顶部")}<ArrowUpRight size={13}/></a></div>
    </footer>
    </>}

  </main>;
}
