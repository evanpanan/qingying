import {t} from '../i18n/core'
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
/** Reveal recognized text only; export and editing always use the complete result. */
export default function TranscriptText({ text, animate = false, streaming = false }: {
    text: string;
    animate?: boolean;
    streaming?: boolean;
}) {
    const [shown, setShown] = useState(animate ? '' : text), [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
    const current = useRef(shown), box = useRef<HTMLDivElement>(null), following = useRef(true), skip = useRef<() => void>(() => { });
    useEffect(() => { const query = matchMedia('(prefers-reduced-motion: reduce)'), changed = () => setReduced(query.matches); query.addEventListener('change', changed); return () => query.removeEventListener('change', changed); }, []);
    useEffect(() => {
        let frame = 0, last = 0, budget = 0, cancelled = false;
        const write = (value: string) => { current.current = value; setShown(value); };
        const finish = () => { cancelled = true; cancelAnimationFrame(frame); write(text); };
        skip.current = finish;
        if (!animate || reduced || !text.startsWith(current.current)) {
            finish();
            return;
        }
        const characters = Array.from(text), rate = Math.max(48, (characters.length - Array.from(current.current).length) / 2.4);
        let index = Array.from(current.current).length;
        const tick = (now: number) => { if (cancelled)
            return; if (last)
            budget += (now - last) * rate / 1000; last = now; const count = Math.floor(budget); if (count) {
            budget -= count;
            index = Math.min(characters.length, index + count);
            write(characters.slice(0, index).join(''));
        } if (index < characters.length)
            frame = requestAnimationFrame(tick); };
        if (index < characters.length)
            frame = requestAnimationFrame(tick);
        return () => { cancelled = true; cancelAnimationFrame(frame); };
    }, [text, animate, reduced]);
    useLayoutEffect(() => { if (following.current && box.current)
        box.current.scrollTop = box.current.scrollHeight; }, [shown]);
    const typing = shown !== text;
    return <div className="transcript-text-wrap" data-typing={typing}><div ref={box} className="transcript-text" role="textbox" aria-label={t("文案全文预览")} aria-readonly="true" aria-multiline="true" tabIndex={0} onScroll={() => { const el = box.current; if (el)
        following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48; }}><span>{shown}</span>{(typing || streaming) && <i className="transcript-caret" aria-hidden="true"/>}</div>{typing && <button className="transcript-reveal-all" onClick={() => skip.current()}>{t("显示全文")}</button>}</div>;
}
