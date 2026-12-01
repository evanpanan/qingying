import './workbench.css'
import {t} from '../i18n/core'
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
export default function WorkbenchPanel({ title, onClose, children, className = '' }: {
    className?: string;
    title: string;
    onClose: () => void;
    children: ReactNode;
}) { const root = useRef<HTMLElement>(null), close = useRef(onClose); useEffect(() => { close.current = onClose; }, [onClose]); useEffect(() => { const changed = () => close.current(); window.addEventListener('lightvid:workspace-change', changed); const prior = document.activeElement as HTMLElement | null; root.current?.focus(); return () => { window.removeEventListener('lightvid:workspace-change', changed); prior?.focus(); }; }, []); return createPortal(<div className="workbench-backdrop" onPointerDown={e => { if (e.target === e.currentTarget)
    close.current(); }}><section ref={root} className={`workbench-panel ${className}`} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onKeyDown={e => { if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    close.current();
} if (e.key === 'Tab') {
    const items = Array.from(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),a[href]') || []);
    const first = items[0], last = items.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === root.current)) {
        e.preventDefault();
        last?.focus();
    }
    else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
    }
} }}><header><h2>{title}</h2><button className="icon-button" aria-label={t("关闭{0}", [title])} onClick={() => close.current()}><X size={17}/></button></header><div className="workbench-panel-content">{children}</div></section></div>, document.body); }
