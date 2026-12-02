import LanguageSwitch from '../i18n/LanguageSwitch'
import {t} from '../i18n/core'
import UsagePreference from './UsagePreference';
import release from '../../release-notes.json';
import { useEffect, useRef, useState } from 'react';
import { Settings2, ChevronUp, HardDrive, Trash2, ArrowUpRight } from 'lucide-react';
export default function DesktopMoreMenu() { const [open, setOpen] = useState(false), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null); useEffect(() => { if (!open)
    return; const outside = (e: PointerEvent) => { const popup=root.current?.querySelector('[role=combobox][aria-expanded=true]')?.getAttribute('aria-controls'); if(popup&&document.getElementById(popup)?.contains(e.target as Node))return; if (!root.current?.contains(e.target as Node))
    setOpen(false); }; document.addEventListener('pointerdown', outside); return () => document.removeEventListener('pointerdown', outside); }, [open]); function action(event: string) { setOpen(false); window.dispatchEvent(new Event(event)); trigger.current?.focus(); } return <div ref={root} className="desktop-more" onKeyDown={e => { if (e.key === 'Escape') {
    setOpen(false);
    trigger.current?.focus();
} }}><button ref={trigger} className="desktop-more-trigger" aria-expanded={open} aria-controls="desktop-more-panel" onClick={() => setOpen(v => !v)}><Settings2 size={17}/><span>{t("轻影")}</span><ChevronUp size={14}/></button>{open && <section id="desktop-more-panel" className="desktop-more-panel" aria-label={t("轻影设置与信息")}><header><strong>{t("轻影")}<small>{release.version}</small></strong></header><button onClick={() => action('lightvid:storage-open')}><HardDrive size={15}/>{t("存储管理")}</button><button onClick={() => action('lightvid:installer-cleanup')}><Trash2 size={15}/>{t("清理安装包")}</button><a href="https://x.com/Yep_Cooper" target="_blank" rel="noopener noreferrer"><ArrowUpRight size={15}/>{t("意见与交流")}<small>@Yep_Cooper</small></a><LanguageSwitch/><UsagePreference /></section>}</div>; }
