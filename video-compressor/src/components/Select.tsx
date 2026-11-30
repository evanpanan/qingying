import {t,uiLabel} from '../i18n/core'
import { Children, isValidElement, useId, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect } from 'react';
import './select.css';
type Option = {
    value: string;
    label: ReactNode;
    disabled?: boolean;
};
interface Props {
    value: string;
    onChange: (e: {
        target: {
            value: string;
        };
    }) => void;
    children: ReactNode;
    disabled?: boolean;
    'aria-label'?: string;
    id?: string;
    className?: string;
}
export default function Select({ value, onChange, children, disabled = false, 'aria-label': label, id, className = '' }: Props) {
    const generated = useId(), menuId = `${generated}-menu`, button = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null), [open, setOpen] = useState(false), [active, setActive] = useState(0), [position, setPosition] = useState<Record<string, string | number>>({});
    const options = Children.toArray(children).filter(isValidElement<{
        value: string;
        disabled?: boolean;
        children: ReactNode;
    }>).map(child => ({ value: String(child.props.value), label: child.props.children, disabled: child.props.disabled })) as Option[];
    const selected = options.find(x => x.value === value), expanded = open && !disabled;
    function place() { const b = button.current?.getBoundingClientRect(); if (!b)
        return; const width = Math.min(innerWidth - 24, Math.max(b.width, 240)), below = innerHeight - b.bottom - 14, above = b.top - 14, up = below < Math.min(320, options.length * 44 + 12) && above > below; setPosition({ position: 'fixed', width, left: Math.max(12, Math.min(b.left, innerWidth - width - 12)), ...(up ? { bottom: innerHeight - b.top + 6, maxHeight: Math.min(320, above) } : { top: b.bottom + 6, maxHeight: Math.min(320, Math.max(100, below)) }) }); }
    function show() { if (disabled)
        return; place(); setActive(Math.max(0, options.findIndex(x => x.value === value && !x.disabled))); setOpen(true); }
    function commit(index: number) { const item = options[index]; if (!item || item.disabled)
        return; onChange({ target: { value: item.value } }); setOpen(false); button.current?.focus(); }
    function move(delta: number) { let n = active; for (let i = 0; i < options.length; i++) {
        n = (n + delta + options.length) % options.length;
        if (!options[n].disabled) {
            setActive(n);
            document.getElementById(`${menuId}-${n}`)?.scrollIntoView({ block: 'nearest' });
            break;
        }
    } }
    function key(e: KeyboardEvent<HTMLButtonElement>) { if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        if (!expanded) {
            show();
            if (e.key === 'Home')
                setActive(Math.max(0, options.findIndex(x => !x.disabled)));
            if (e.key === 'End')
                setActive(options.map(x => !x.disabled).lastIndexOf(true));
            return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp')
            move(e.key === 'ArrowDown' ? 1 : -1);
        else if (e.key === 'Home')
            setActive(Math.max(0, options.findIndex(x => !x.disabled)));
        else if (e.key === 'End')
            setActive(options.map(x => !x.disabled).lastIndexOf(true));
        else
            commit(active);
    }
    else if (e.key === 'Escape') {
        if (expanded) {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
        }
    }
    else if (e.key === 'Tab')
        setOpen(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        const n = options.findIndex(x => !x.disabled && typeof x.label === 'string' && x.label.toLowerCase().startsWith(e.key.toLowerCase()));
        if (n >= 0) {
            e.preventDefault();
            if (!expanded)
                show();
            setActive(n);
        }
    } }
    useEffect(() => { if (!expanded)
        return; const close = () => setOpen(false); const outside = (e: Event) => { if (!button.current?.contains(e.target as Node) && !menu.current?.contains(e.target as Node))
        setOpen(false); }, scroll = (e: Event) => { if (!menu.current?.contains(e.target as Node))
        setOpen(false); }; document.addEventListener('pointerdown', outside, true); window.addEventListener('scroll', scroll, true); window.addEventListener('resize', close); return () => { document.removeEventListener('pointerdown', outside, true); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', close); }; }, [expanded]);
    return <><button ref={button} id={id || generated} type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={expanded} aria-controls={expanded ? menuId : undefined} aria-activedescendant={expanded ? `${menuId}-${active}` : undefined} data-value={value} className={`lightvid-select ${className}`} disabled={disabled} onClick={() => expanded ? setOpen(false) : show()} onKeyDown={key} onBlur={() => setOpen(false)}><span>{uiLabel(selected?.label || t("请选择"))}</span><ChevronDown size={16}/></button>{expanded && createPortal(<div ref={menu} id={menuId} role="listbox" aria-label={label || t("选项")} className="lightvid-select-menu" style={position}>{options.map((item, n) => <div key={item.value} id={`${menuId}-${n}`} role="option" aria-selected={item.value === value} aria-disabled={!!item.disabled} data-value={item.value} className={active === n ? 'is-active' : ''} onPointerMove={() => { if (!item.disabled)
        setActive(n); }} onPointerDown={e => e.preventDefault()} onClick={() => commit(n)}><span>{uiLabel(item.label)}</span>{item.value === value && <Check size={15}/>}</div>)}</div>, document.body)}</>;
}
