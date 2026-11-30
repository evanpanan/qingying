import {t} from '../i18n/core'
import { useRef } from 'react';
export default function RepairComparison({ original, result, start }: {
    original: string;
    result: string;
    start: number;
}) { const before = useRef<HTMLVideoElement>(null); return <div className="repair-comparison"><div><strong>{t("原片")}</strong><video ref={before} src={original} muted playsInline onLoadedMetadata={() => { if (before.current)
    before.current.currentTime = start; }}/></div><div><strong>{t("试修结果 · 3 秒以内")}</strong><video src={result} controls playsInline onPlay={() => void before.current?.play().catch(() => { })} onPause={() => before.current?.pause()} onTimeUpdate={e => { if (before.current && Math.abs(before.current.currentTime - (start + e.currentTarget.currentTime)) > .15)
    before.current.currentTime = start + e.currentTarget.currentTime; }}/></div><small>{t("播放右侧结果同步对比。试修不改变完整导出的时间范围。")}</small></div>; }
