import {t,uiLabel} from '../i18n/core'
import { useCallback, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Monitor, X, Search, CodeXml, ShieldCheck } from 'lucide-react';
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
import './landing-refresh.css';
import { GuideCards } from '../seo/GuidePages';
import { SeoLinks } from '../seo/SeoContent';
const faq = [
    ['哪些网站可以下载？', '抖音、小红书、B站、YouTube 等公开作品，粘贴链接即可。'],
    ['在线版与桌面版有什么不同？', '网页打开即用；桌面增加原生 AI 修复、大文件处理和应用内更新。网页语音与高清任务限 60 秒、200 MB。'],
    ['能同时下载多个视频吗？', '同时下载两个，其余自动排队。'],
    ['能转换成哪些格式？', 'MP4、MOV、MKV、WebM 和 MP3，原文件始终保留。'],
    ['能从链接提取文案吗？', '可以，在链接输入处点击“提取文案”，无需先保存视频。'],
    ['能单独下载 MP3 吗？', '可以，解析后选择「MP3 音频」。'],
    ['修复能恢复所有细节吗？', '先预览再导出。复杂背景可能留有修补痕迹。'],
    ['高清增强与 AI 超分有什么区别？', '自然增强降噪、锐化；AI 2×超分需要 macOS 26 和支持的 Apple Silicon 设备。'],
    ['换配音会保留背景音乐吗？', '目前会替换整个原音轨；只换字幕则保留原声音。'],
    ['下载失败怎么办？', '确认作品公开可访问，或使用桌面版重试。'],
];
export default function Landing({ onNavigate, compact = false, intent = 'download' }: {
    intent?: 'download' | 'transcript';
    onNavigate: (page: Page) => void;
    compact?: boolean;
}) {
    const [working, setWorking] = useState(false);
    const workingChanged = useCallback((value: boolean) => setWorking(value), []);
    const [query, setQuery] = useState('');
    const [showAllFaq, setShowAllFaq] = useState(false);
    const [faqIndex, setFaqIndex] = useState<number | null>(null);
    const [guidanceKey, setGuidanceKey] = useState(0);
    const { root: heroRef, active: heroActive } = useMotionActivity<HTMLElement>();
    const { root: footerRef, active: footerActive } = useMotionActivity<HTMLElement>();
    const surface = useSurfaceMotion();
    const guideToLink = useCallback(() => setGuidanceKey(value => value + 1), []);
    const filtered = PLATFORMS.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
    return <main className={compact ? "seo-landing" : undefined}>
    <section className="hero-stage" data-working={working} ref={heroRef} data-motion={heroActive ? 'running' : 'paused'}>
      <div className="hero-copy reveal"><span className="eyebrow"><span className="tiny-orbit"/>YOUR VIDEOS. WITH YOU.</span><h1>{t("喜欢的视频，")}<br /><em>{t("留在你身边。")}</em></h1><p>{t("保存视频，也照顾每一帧。")}<br />{t("去掉干扰，换种语言，轻松分享。")}</p><HeroRibbon /><button className="text-link" onClick={guideToLink} aria-controls="share-link">{t("从一个链接开始")}<span><ArrowRight size={17}/></span></button><div className="hero-assurances"><span><ShieldCheck size={13}/>{t("本机处理")}</span><span>{t("免费使用")}</span><span>{t("开源制作")}</span></div></div>
      <div className={compact ? "hero-tool" : "hero-tool reveal"} id="download-tool" onPointerMove={surface.onPointerMove} onPointerLeave={surface.onPointerLeave}><span className="tool-caption">A GOOD FIND DESERVES TO STAY.</span><DownloadTool intent={intent} guidanceKey={guidanceKey} onWorkingChange={workingChanged}/></div>
    </section>
    <ExperienceGallery onNavigate={onNavigate}/>
    <section className="platform-section" id="platforms"><div className="section-heading"><div><span className="eyebrow">ONE LINK. MANY PLACES.</span><h2>{t("从这些地方，")}<em>{t("带走灵感。")}</em></h2></div><div className="platform-search"><Search size={15}/><label className="sr-only" htmlFor="platform-search">{t("搜索平台")}</label><input id="platform-search" placeholder={t("搜索平台")} value={query} onChange={(e) => setQuery(e.target.value)}/>{query ? <button className="icon-button" aria-label={t("清除平台搜索")} onClick={() => setQuery('')}><X size={14}/></button> : <span className="search-hint">⌕</span>}</div></div>

      {filtered.length > 0 && <PlatformCarousel items={query.trim() ? filtered : REPRESENTATIVE_PLATFORMS} searching={!!query.trim()} onChoose={guideToLink}/>}
      {!filtered.length && <p className="muted-note">{t("直接粘贴链接试试。")}</p>}
    </section>
    <NeedsGallery onNavigate={onNavigate}/>
    {!isTauri() && <section className="desktop-section" id="desktop"><div><span className="eyebrow">ON YOUR DESKTOP.</span><h2>{t("更大的文件，")}<br /><em>{t("更从容地处理。")}</em></h2><p>{t("下载、修复和提取文案。")}<br />{t("都在你的 Mac 上完成。")}</p><a className="primary-button" href="https://github.com/evanpanan/qingying/releases/download/v1.26.0/LightVid_1.26.0_aarch64.pkg" download><Monitor size={18}/>{t("下载 macOS 安装版")}<ArrowDown size={17}/></a><a className="desktop-dmg-alternative" href="https://github.com/evanpanan/qingying/releases/download/v1.26.0/_1.26.0_aarch64.dmg" download>{t("使用 DMG 拖拽安装 ↗")}</a><p className="muted-note">{t("Apple Silicon · 安装包约 380 MB · v1.26.0 · 更新：")}<time dateTime="2026-11-30">2026-11-30</time></p><details className="release-summary"><summary>{t("本次更新")}</summary><ol>{release.items.map(item => <li key={item}>{uiLabel(item)}</li>)}</ol></details><details className="install-help"><summary>{t("macOS 提示无法打开？")}</summary><p>{t("打开 PKG 后按系统向导安装；DMG 可拖入“应用程序”。若 macOS 拦截，请前往“系统设置 → 隐私与安全性”允许本次打开。")}</p></details></div><DesktopTour /></section>}
    <section className="faq-section" aria-label={t("常见问题")}><div className="faq-heading"><h2>{t("常见问题")}</h2><button className="quiet-button" aria-expanded={showAllFaq} aria-controls="faq-list" onClick={() => { setShowAllFaq(!showAllFaq); setFaqIndex(null); }}>{showAllFaq ? t("收起问题") : t("查看全部 {0} 个问题", [faq.length])}<ArrowRight size={13}/></button></div><div id="faq-list" className="faq-grid">{faq.slice(0, showAllFaq ? faq.length : 4).map(([question, answer], index) => <div className="faq-item" key={t(question)}><button aria-expanded={faqIndex === index} aria-controls={`faq-answer-${index}`} onClick={() => setFaqIndex(faqIndex === index ? null : index)}><span>{uiLabel(question)}</span><PlusSign open={faqIndex === index}/></button>{faqIndex === index && <p id={`faq-answer-${index}`} className="reveal">{uiLabel(answer)}</p>}</div>)}</div></section>
    <GuideCards />
    <footer className="studio-footer" ref={footerRef} data-motion={footerActive ? 'running' : 'paused'}>
      <div className="footer-top"><div className="footer-brand"><span className="eyebrow">A LITTLE TOOL. A LOT OF CARE.</span><ParticleWordmark /><div className="footer-tagline">{t("轻影 / 让好内容，留在身边。")}</div><p>{t("让创作，轻一点。")}</p></div>
        <div className="footer-maker"><span className="eyebrow">MEET THE MAKER</span><a className="author-card" href="https://x.com/Yep_Cooper" target="_blank" rel="noopener noreferrer" aria-label={t("访问作者 Cooper 的 X（推特）主页")}><span className="author-avatar"><img src="/cooper-avatar.jpg" alt={t("Cooper 的头像")} width={52} height={52} loading="lazy"/><span className="author-status" aria-hidden="true" title={t("装饰性呼吸光点，不代表实时在线状态")}/></span><span className="author-details"><strong>Cooper <span className="author-x">𝕏</span></strong><small>@Yep_Cooper</small></span><span className="author-arrow"><ArrowUpRight size={19}/></span></a><p>{t("更新与交流，欢迎来聊。")}</p><a className="footer-source" href="https://github.com/evanpanan/qingying" target="_blank" rel="noopener noreferrer"><CodeXml size={15}/>{t("查看开源代码")}<ArrowUpRight size={14}/></a></div>
      </div>
      <SeoLinks variant="footer"/>
      <div className="footer-bottom"><small>{t("© 2026 LightVid · 仅下载你拥有或获授权的内容")}</small><FooterAppreciation /><a href="#home" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>{t("回到顶部")}<ArrowUpRight size={13}/></a></div>
    </footer>

  </main>;
}
function PlusSign({ open }: {
    open: boolean;
}) { return <span className={`faq-plus ${open ? 'open' : ''}`} aria-hidden="true">+</span>; }
