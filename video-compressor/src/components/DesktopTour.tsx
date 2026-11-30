import {t,uiLabel} from '../i18n/core'
import { useEffect, useState } from 'react';
import { Download, Eraser, ArrowLeftRight, Minimize2, FileText, Check, Play, Music2 } from 'lucide-react';
import { useMotionActivity } from '../lib/motion-activity';
const items = [{ name: '下载', icon: Download, caption: '视频、MP3，直接保存' }, { name: '修复', icon: Eraser, caption: '只修补选中的区域' }, { name: '转换', icon: ArrowLeftRight, caption: '换个格式，接着创作' }, { name: '压缩', icon: Minimize2, caption: '轻一点，分享快一点' }, { name: '文案', icon: FileText, caption: '把视频里的话留下来' }];
export default function DesktopTour() {
    const [tab, setTab] = useState(0), { root, active } = useMotionActivity<HTMLDivElement>();
    useEffect(() => { if (!active)
        return; const id = setInterval(() => setTab(n => (n + 1) % items.length), 4500); return () => clearInterval(id); }, [active]);
    const Current = items[tab].icon;
    return <div ref={root} className="desktop-tour" data-motion={active ? 'running' : 'paused'} aria-label={t("桌面版功能演示")}><div className="desktop-tour-bar"><span><i /><i /><i /></span><small>{t("LIGHTVID / MAC · 功能演示")}</small></div><div className="desktop-tour-body"><div className="desktop-tour-tools" role="tablist" aria-label={t("桌面版演示功能")}>{items.map((item, i) => <button key={item.name} id={`tour-tab-${i}`} role="tab" aria-selected={tab === i} aria-controls="tour-panel" tabIndex={tab === i ? 0 : -1} onClick={() => setTab(i)} onMouseEnter={() => setTab(i)} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const next = (i + ((e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1) + items.length) % items.length;
        setTab(next);
        document.getElementById(`tour-tab-${next}`)?.focus();
    } }}><item.icon size={14}/>{uiLabel(item.name)}</button>)}</div><div className="desktop-tour-features" role="tabpanel" id="tour-panel" aria-labelledby={`tour-tab-${tab}`}><div className="desktop-mini-header"><strong><Current size={14}/>{t(items[tab].name)}</strong><span>{t("我的视频.mp4")}</span></div><div key={tab} className="tour-content" data-tab={tab}>
 {tab === 0 && <div className="tour-download"><div className="tour-link">↗ v.douyin.com/…</div><div className="tour-video"><Play size={27}/><span>{t("喜欢的视频")}</span></div><div className="tour-download-row"><span><Check size={13}/> MP4</span><span><Music2 size={13}/> MP3</span><Download size={17}/></div></div>}
 {tab === 1 && <div className="desktop-mini-picture" aria-label={t("去水印动画演示")}><span className="repair-stamp">WATERMARK</span><span className="art-selection"/><span className="repair-scan"/><span className="repair-done"><Check size={20}/></span></div>}
 {tab === 2 && <div className="tour-convert"><span>MOV</span><ArrowLeftRight size={25}/><strong>MP4<Check size={15}/></strong></div>}
 {tab === 3 && <div className="tour-compress"><div><span>{t("原视频")}</span><strong>128 MB</strong><i /></div><div><span>{t("轻一点")}</span><strong>38 MB</strong><i /></div></div>}
 {tab === 4 && <div className="tour-transcript"><div className="tour-wave">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ animationDelay: `${i * .09}s` }}/>)}</div><p>{t("把喜欢，留在身边。")}</p><p>{t("把声音，变成文字。")}</p><span>{t("复制文案 ↗ TXT / SRT")}</span></div>}
 <div className="desktop-mini-timeline"><span /></div></div><small>{t(items[tab].caption)}</small></div></div><p>{t("本机处理 · 原文件始终保留")}</p></div>;
}
