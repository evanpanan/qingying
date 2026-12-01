import {uiError} from '../i18n/core'
import release from '../../release-notes.json'
import {t,uiMessage,localizedPath} from '../i18n/core'
import { measureFeature } from '../lib/product-analytics';
import type { Feature } from '../lib/usage-events';
import '../components/product-simplify.css';
import { useToolSource, takeCleanupGoal } from '../lib/tool-source';
import ContinueActions from '../components/ContinueActions';
import TaskTiming from '../components/TaskTiming';
import WorkbenchPanel from '../components/WorkbenchPanel';
import Select from '../components/Select';
import { invoke, convertFileSrc } from '@tauri-apps/api/core';
import RepairComparison from '../components/RepairComparison';
import type { ResultRecord } from '../lib/result-history';
import { open } from '@tauri-apps/plugin-dialog';
import { regionActive } from '../../desktop-ai/region-time.mjs';
import { useDesktopTask } from '../lib/desktop-tasks';
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { Upload, Eraser, Download, Monitor, RotateCcw, ShieldCheck, X, Plus, Trash2, History, Settings2 } from 'lucide-react';
import { cleanVideo, previewQuick } from '../lib/cleanup';
import { SUBTITLE_REGION, WATERMARK_REGION, validRegions, MAX_REPAIR_REGIONS, RESIZE_HANDLES, RESIZE_LABELS, resizeRegion, type ResizeHandle, type CleanupMode, type RepairRegion } from '../lib/cleanup-geometry';
import { isTauri } from '../lib/env';
import { DesktopRepair, type RepairFile } from '../lib/desktop-repair';
import { useDesktopVideoDrop } from '../lib/desktop';
import { cleanupLimit, fitCleanupRange, cleanupBlocked, repairSelection, goalOptions, type ProcessingGoal } from '../lib/cleanup-state';
import ResultHistory from '../components/ResultHistory';
import { translateVideo, type TranslateOptions } from '../lib/translation';
import { rememberBrowserResult } from '../lib/result-history';
import '../cleanup.css';
function ToolOptions({native,title,className,children}:{native:boolean;title:ReactNode;className:string;children:ReactNode}) {
    return native ? <details className={className}><summary>{title}</summary>{children}</details> : <section className={className}>{children}</section>;
}
function monotonicTime() { return performance.now(); }
function regionActiveSafe(r: RepairRegion, t: number) { try {
    return regionActive(r, t);
}
catch {
    return false;
} }
export default function Cleanup({ active: visible = true, hideIntro = false }: {
    active?: boolean;
    hideIntro?: boolean;
}) {
    const native = isTauri();
    const [historyOpen, setHistoryOpen] = useState(false), [regionOpen, setRegionOpen] = useState(false), [stageSize, setStageSize] = useState({ width: 0, height: 0 });
    const stage = useRef<HTMLDivElement>(null);
    const [historyVersion, setHistoryVersion] = useState(0);
    const [desktop] = useState(() => new DesktopRepair());
    const [nativeResult, setNativeResult] = useState(''), [trial, setTrial] = useState<{
        url: string;
        start: number;
    } | null>(null), [trialEstimate, setTrialEstimate] = useState('');
    const [goal, setGoal] = useState<ProcessingGoal>('repair'), [subtitles, setSubtitles] = useState(true), [dub, setDub] = useState(true);
    const [enhancement, setEnhancement] = useState<'off' | 'natural' | 'ai2x'>('off'), [enhancementSize, setEnhancementSize] = useState<'original' | '1080p'>('original'), [hdSupport, setHDSupport] = useState({ supported: false, reason: '正在检测 AI 2×增强支持情况…' });
    const [voice, setVoice] = useState('af_heart'), [repairMethod, setRepairMethod] = useState<'quick' | 'ai'>(native ? 'ai' : 'quick'), [srt, setSrt] = useState('');
    const [file, setFile] = useState<RepairFile | null>(null), [url, setUrl] = useState(''), [size, setSize] = useState({ width: 0, height: 0, duration: 0 });
    const [regions, setRegions] = useState<RepairRegion[]>([]), [active, setActive] = useState(0), [mode, setMode] = useState<CleanupMode>(native ? 'ai' : 'quick');
    const [time, setTime] = useState(0), [start, setStart] = useState(0), [end, setEnd] = useState(0), [busy, setBusy] = useState(false), [progress, setProgress] = useState(0);
    const [dragging, setDragging] = useState(false), [rangeNotice, setRangeNotice] = useState('');
    const [liveFrame, setLiveFrame] = useState(''), [following, setFollowing] = useState(false);
    const tracking = useRef(false);
    function updateProgress(p: number, text: string, meta?: {
        time?: number;
        frame?: string;
    }) { setProgress(p); setStatus(text); if (!tracking.current)
        return; if (meta?.frame === '')
        setLiveFrame(''); if (meta?.frame && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(meta.frame) && meta.frame.length < 200000)
        setLiveFrame(meta.frame); if (Number.isFinite(meta?.time)) {
        const next = Math.min(size.duration, Math.max(0, meta!.time!));
        setTime(next);
        if (video.current && !video.current.seeking)
            video.current.currentTime = next;
    }
    else if (!native && p > 5 && p < 100) {
        const next = size.duration * p / 100;
        setTime(next);
        if (video.current && !video.current.seeking)
            video.current.currentTime = next;
    } }
    const [status, setStatus] = useState(''), [error, setError] = useState(''), [preview, setPreview] = useState(''), [result, setResult] = useState('');
    const input = useRef<HTMLInputElement>(null), video = useRef<HTMLVideoElement>(null), origin = useRef<{
        x: number;
        y: number;
        index: number;
        action: ResizeHandle | 'move' | 'draw';
        region: RepairRegion;
        pointerId: number;
        minWidth: number;
        minHeight: number;
    } | null>(null), abort = useRef<AbortController | null>(null), mounted = useRef(true);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; abort.current?.abort(); desktop.dispose(); }; }, [desktop]);
    useEffect(() => () => { if (url)
        URL.revokeObjectURL(url); }, [url]);
    useEffect(() => () => { if (preview)
        URL.revokeObjectURL(preview); }, [preview]);
    useEffect(() => () => { if (result)
        URL.revokeObjectURL(result); }, [result]);
    useDesktopTask(busy, 'cleanup', status || '处理视频', progress);
    const region = regions[active];
    function invalidate() { setSrt(''); setPreview(''); setResult(''); setNativeResult(''); setTrial(null); setTrialEstimate(''); setStatus(''); setError(''); }
    function changeRegion(next: RepairRegion, index = active) { setRegions(items => items.map((r, i) => i === index ? next : r)); invalidate(); }
    function addRegion() { if (busy || regions.length >= MAX_REPAIR_REGIONS)
        return; setRegions(items => [...items, { ...WATERMARK_REGION }]); setActive(regions.length); invalidate(); }
    function removeRegion(index: number) { if (busy)
        return; setRegions(items => items.filter((_, i) => i !== index)); setActive(Math.max(0, Math.min(active, regions.length - 2))); invalidate(); }
    function normalizeRange(nextMode: CleanupMode = mode, remove = removeRegions, method = repairMethod, from = start, to = end) {
        const limit = cleanupLimit(nextMode, native, remove, method), range = fitCleanupRange(from, to, size.duration, limit);
        setStart(range.start);
        setEnd(range.end);
        setRangeNotice(range.start !== from || range.end !== to ? (Number.isFinite(limit) ? `浏览器处理范围已调整为 ${range.start.toFixed(1)}–${range.end.toFixed(1)} 秒，较长视频可使用桌面版。` : '已将处理范围调整到视频有效时段。') : '');
    }
    function changeMode(next: CleanupMode) { setMode(next); invalidate(); normalizeRange(next, removeRegions, repairMethod, next === 'translate' ? 0 : start, next === 'translate' ? Math.min(native ? size.duration : 60, size.duration) : end); }
    function chooseGoal(next: ProcessingGoal) {
        setGoal(next);
        if (next === 'subtitle-track')
            setEnhancement('off');
        if (next === 'enhance' && enhancement === 'off')
            setEnhancement('natural');
        const options = goalOptions(next);
        setSubtitles(options.subtitles);
        setDub(options.dub);
        changeMode(next === 'repair' ? repairMethod : next === 'subtitle-track' ? 'subtitle-track' : next === 'enhance' ? 'enhance' : 'translate');
    }
    const effectiveRegions = repairSelection(regions);
    const wantsRepair = regions.length > 0;
    const processingMode = mode === 'enhance' && wantsRepair ? repairMethod : mode;
    const removeRegions = wantsRepair;
    function loadFile(next: RepairFile, source: string, prepared = false) {
        if (!prepared)
            desktop.dispose();
        setTrial(null);
        setTrialEstimate('');
        setNativeResult('');
        setFile(next);
        setUrl(source);
        setSize({ width: 0, height: 0, duration: 0 });
        setTime(0);
        setStart(0);
        setEnd(0);
        setRegions([]);
        setActive(0);
        setPreview('');
        setResult('');
        setSrt('');
        setRangeNotice('');
        setError('');
        setStatus('');
        setProgress(0);
        setDragging(false);
    }
    function select(next?: File) { if (!next || busy)
        return; if (!next.type.startsWith('video/') && !/\.(mp4|mov|mkv|webm|avi|m4v|wmv|flv|3gp|mpg|mpeg|ts|m2ts|vob|ogv)$/i.test(next.name)) {
        setError('请拖入视频文件，暂不支持文件夹或其他文件类型。');
        return;
    } if (!native && next.size > 500 * 1024 * 1024) {
        setError('请使用 500 MB 以内的视频');
        return;
    } loadFile(next, URL.createObjectURL(next)); }
    async function importNative(path: string) { if (busy)
        return; await run(async (signal) => { setStatus('正在导入本机视频…'); const loaded = await desktop.open(path, signal); loadFile(loaded.file, loaded.url, true); }); }
    useDesktopVideoDrop(visible && !busy, files => { if (typeof files[0]?.file === 'string')
        void importNative(files[0].file); }, { tool: 'cleanup', hover: setDragging, invalid: () => setError('请拖入视频文件，暂不支持文件夹或其他文件类型。') });
    async function pickSource() { if (!native) {
        input.current?.click();
        return;
    } try {
        const path = await open({ multiple: false, filters: [{ name: '视频', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'wmv', 'flv', 'ts'] }] });
        if (typeof path === 'string')
            await importNative(path);
    }
    catch (e) {
        setError(String(e));
    } }
    useToolSource('cleanup', visible && !busy, source => { if (typeof source.file === 'string')
        void importNative(source.file);
    else
        select(source.file); });
    const consumeGoal = useEffectEvent(() => { const next = takeCleanupGoal(); if (next)
        chooseGoal(next); });
    useEffect(() => { if (!visible || busy)
        return; const consume = () => consumeGoal(); consume(); window.addEventListener('lightvid:goal', consume); return () => window.removeEventListener('lightvid:goal', consume); }, [visible, busy]);
    function point(e: PointerEvent<HTMLDivElement>) { const b = e.currentTarget.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)) }; }
    function down(e: PointerEvent<HTMLDivElement>) {
        if (busy || mode === 'subtitle-track' || origin.current)
            return;
        const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-region]');
        const index = hit ? Number(hit.dataset.region) : active;
        if (!regions[index])
            return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setActive(index);
        const handle = (e.target as HTMLElement).closest<HTMLElement>('[data-resize]')?.dataset.resize as ResizeHandle | undefined;
        const bounds = e.currentTarget.getBoundingClientRect();
        origin.current = { ...point(e), index, action: handle || (hit ? 'move' : 'draw'), region: { ...regions[index] }, pointerId: e.pointerId, minWidth: Math.max(8 / size.width, 12 / bounds.width), minHeight: Math.max(8 / size.height, 12 / bounds.height) };
    }
    function drag(e: PointerEvent<HTMLDivElement>) {
        const o = origin.current;
        if (!o || busy || o.pointerId !== e.pointerId)
            return;
        const p = point(e);
        if (o.action !== 'move' && o.action !== 'draw')
            changeRegion(resizeRegion(o.region, o.action, p.x - o.x, p.y - o.y, o.minWidth, o.minHeight), o.index);
        else if (o.action === 'move')
            changeRegion({ ...o.region, x: Math.max(0, Math.min(1 - o.region.width, o.region.x + p.x - o.x)), y: Math.max(0, Math.min(1 - o.region.height, o.region.y + p.y - o.y)) }, o.index);
        else if (Math.abs(p.x - o.x) > .002 && Math.abs(p.y - o.y) > .002)
            changeRegion({ ...o.region, x: Math.min(p.x, o.x), y: Math.min(p.y, o.y), width: Math.abs(p.x - o.x), height: Math.abs(p.y - o.y) }, o.index);
    }
    function resizeKey(e: KeyboardEvent<HTMLButtonElement>, handle: ResizeHandle, index: number) {
        if (busy || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
            return;
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? .02 : .005;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        changeRegion(resizeRegion(regions[index], handle, dx, dy, 8 / size.width, 8 / size.height), index);
    }
    async function run(job: (signal: AbortSignal) => Promise<void>, feature?: Feature) { if (busy)
        return; setBusy(true); setError(''); setProgress(0); const controller = new AbortController(); abort.current = controller; try {
        if (feature)
            await measureFeature(feature, () => job(controller.signal), controller.signal);
        else
            await job(controller.signal);
    }
    catch (e) {
        if (mounted.current) {
            setError(controller.signal.aborted ? '操作已停止' : (e instanceof Error ? e.message : typeof e === 'string' ? e : '处理失败，请重试'));
            setStatus('');
        }
    }
    finally {
        tracking.current = false;
        if (mounted.current) {
            setBusy(false);
            setFollowing(false);
            setLiveFrame('');
        }
        abort.current = null;
    } }
    async function showPreview() {
        if (!file || !video.current || mode !== 'enhance' && !validRegions(regions) || mode === 'ai' && !native)
            return;
        await run(async (signal) => {
            setStatus('正在生成修补预览…');
            if (!native && !(file instanceof File))
                throw new Error('请重新选择视频');
            const blob = native ? await desktop.run(file, processingMode, effectiveRegions, size.width, size.height, start, end, time, true, (p, text) => { setProgress(p); setStatus(text); }, signal, { enhancement, enhancementSize, duration: size.duration }) : await previewQuick(file as File, regions, size.width, size.height, time, { enhancement, enhancementSize, duration: size.duration }, processingMode === 'enhance', signal);
            signal.throwIfAborted();
            if (!(blob instanceof Blob))
                throw new Error('未生成预览');
            setPreview(URL.createObjectURL(blob));
            setStatus('预览已生成，请检查修补痕迹后导出');
        }, 'repair_preview');
    }
    async function tryClip() { if (!file || !ready || blocked || mode === 'translate' || mode === 'subtitle-track')
        return; const from = Math.min(time, Math.max(0, size.duration - .1)), to = Math.min(size.duration, from + 3), began = monotonicTime(); await run(async (signal) => { setStatus('正在试修短片段…'); const id = await desktop.run(file, processingMode, effectiveRegions, size.width, size.height, from, to, from, false, updateProgress, signal, { title: file.name + ' · 3秒试修', enhancement, enhancementSize, duration: size.duration }); if (typeof id !== 'string')
        throw Error('未生成试修结果'); const item = (await invoke<ResultRecord[]>('library_list')).find(r => r.id === id); if (!item?.path)
        throw Error('试修结果暂不可用'); setTrial({ url: convertFileSrc(item.path), start: from }); setTrialEstimate(`试修用时 ${((monotonicTime() - began) / 1000).toFixed(1)} 秒`); setHistoryVersion(v => v + 1); setStatus('试修完成，请对比接缝与闪烁后再处理完整视频'); }, 'repair_preview'); }
    async function exportVideo() {
        if (!file || blocked || mode === 'ai' && !native)
            return;
        invalidate();
        await run(async (signal) => {
            tracking.current = true;
            setFollowing(true);
            setLiveFrame('');
            setStatus(mode === 'enhance' ? '正在增强并导出视频…' : '正在修补并导出视频…');
            const translation: TranslateOptions = { duration: size.duration, start, end, voice, removeRegions: wantsRepair, repairMethod, subtitles, dub, enhancement, enhancementSize };
            if (native) {
                const job = await desktop.run(file, processingMode, effectiveRegions, size.width, size.height, start, end, time, false, updateProgress, signal, mode === 'translate' ? translation : { enhancement, enhancementSize, duration: size.duration });
                if (typeof job !== 'string')
                    throw new Error('未生成结果');
                setNativeResult(job);
            }
            else {
                if (!(file instanceof File))
                    throw new Error('请重新选择视频');
                let blob: Blob;
                if (mode === 'translate') {
                    const translated = await translateVideo(file, effectiveRegions, size.width, size.height, translation, updateProgress, signal);
                    blob = translated.blob;
                    setSrt(translated.srt);
                }
                else
                    blob = await cleanVideo(file, regions, size.width, size.height, p => updateProgress(p, '正在处理视频…'), mode === 'subtitle-track', { enhancement, enhancementSize, duration: size.duration }, processingMode === 'enhance', signal);
                signal.throwIfAborted();
                setResult(URL.createObjectURL(blob));
                try {
                    await rememberBrowserResult(file.name, (mode === 'translate' ? !dub ? 'translate-subtitles' : !subtitles ? 'translate-dub' : 'translate' : mode) + (enhancement !== 'off' && mode !== 'enhance' ? '+hd' : ''), blob);
                }
                catch {
                    setError('处理成功，但浏览器未能保存历史，请立即下载结果');
                }
            }
            setHistoryVersion(v => v + 1);
            setProgress(100);
            setStatus('处理完成，已加入处理历史，原文件未改动');
        }, mode === 'translate' ? subtitles && dub ? 'subtitles_dubbing' : dub ? 'dubbing' : 'subtitles' : mode === 'subtitle-track' ? 'subtitle_track' : mode === 'enhance' ? 'enhance' : 'repair');
    }
    const ready = !!file && size.width > 0 && size.duration > 0;
    const timeError = effectiveRegions.some(r => r.end !== undefined && r.end > size.duration + .001) ? '选区结束时间不能超过视频长度。' : '';
    const enhancementError = !native && enhancement === 'ai2x' ? 'AI 2×高清增强需要支持的 macOS 桌面设备。' : !native && enhancement !== 'off' && (size.duration > 60 || Number(file?.size) > 200 * 1024 * 1024) ? '网页高清增强请使用 60 秒、200 MB 以内的视频，较大或较长视频请用桌面版。' : mode === 'enhance' && enhancement === 'off' ? '请选择高清增强方式。' : '';
    const blocked = enhancementError || timeError || cleanupBlocked(file, size.width, size.duration, processingMode, native, effectiveRegions, wantsRepair, repairMethod, start, end, subtitles, dub);
    const rangeLimit = cleanupLimit(mode, native, wantsRepair, repairMethod);
    const showRegions = mode !== 'subtitle-track';
    useEffect(() => { if (!native || !ready)
        return; let active = true; void invoke<{
        supported: boolean;
        reason: string;
    }>('enhancement_support', { width: size.width, height: size.height }).then(r => { if (active)
        setHDSupport(r || { supported: false, reason: '请升级桌面版以使用 AI 高清增强' }); }).catch(() => { if (active)
        setHDSupport({ supported: false, reason: 'AI 高清增强暂不可用，可选择自然增强' }); }); return () => { active = false; }; }, [native, ready, size.width, size.height]);
    useEffect(() => { if (!native || !stage.current)
        return; const observer = new ResizeObserver(([entry]) => setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height })); observer.observe(stage.current); return () => observer.disconnect(); }, [native, file, visible, showRegions]);
    const fittedWidth = native && stageSize.width && size.width ? Math.max(1, Math.min(stageSize.width, stageSize.height * size.width / size.height)) : undefined;
    const regionSettings = region && <><label className="region-purpose">{t("修补范围")}<Select aria-label={t("当前选区修补范围")} value={region.fill || 'area'} disabled={busy} onChange={e => changeRegion({ ...region, fill: e.target.value as 'area' | 'text' })}><option value="area">{t("整个选区 · 通用修补")}</option><option value="text">{t("文字笔画 · 固定浅色字")}</option></Select></label>{region.fill === 'text' && <small>{(native ? t("只填补浅色字及描边，保留字缝背景。固定水印请先预览；移动、变色或不透明图案请用整个选区。") : t("仅适合固定浅色字；其他内容用整个选区。"))}</small>}<div className="region-timing"><label>{t("生效范围")}<Select aria-label={t("当前选区生效范围")} value={region.start === undefined ? 'all' : 'timed'} disabled={busy || !ready} onChange={e => changeRegion({ ...region, start: e.target.value === 'all' ? undefined : Math.min(time, Math.max(0, size.duration - .1)), end: e.target.value === 'all' ? undefined : Math.min(size.duration, time + 5) })}><option value="all">{t("整段视频")}</option><option value="timed">{t("指定时间段")}</option></Select></label>{region.start !== undefined && <><label>{t("从（秒）")}<input aria-label={t("选区开始（秒）")} type="number" min={0} max={size.duration} step={.1} value={region.start} disabled={busy} onChange={e => changeRegion({ ...region, start: Number(e.target.value) })}/></label><label>{t("到（秒）")}<input aria-label={t("选区结束（秒）")} type="number" min={0} max={size.duration} step={.1} value={region.end ?? size.duration} disabled={busy} onChange={e => changeRegion({ ...region, end: Number(e.target.value) })}/></label><button className="quiet-button" disabled={busy} onClick={() => changeRegion({ ...region, start: time })}>{t("当前帧设为开始")}</button><button className="quiet-button" disabled={busy} onClick={() => changeRegion({ ...region, end: time })}>{t("当前帧设为结束")}</button><small>{regionActiveSafe(region, time) ? t("当前时间会修补此选区") : t("当前时间不修补此处")}</small></>}<small>{t("时间以原视频为准，仅在此时间段修补。")}</small></div><button className="quiet-button" disabled={busy} onClick={() => changeRegion({ ...region, ...SUBTITLE_REGION })}>{t("底部字幕位置")}</button><button className="quiet-button" disabled={busy} onClick={() => changeRegion({ ...region, ...WATERMARK_REGION })}>{t("右上角水印位置")}</button></>;
    const goalItems = [{ id: 'repair', title: '去字幕／水印', desc: '只修补选区，保留原声音' }, { id: 'subtitles', title: '英文字幕', desc: '生成英文字幕，保留原声音' }, { id: 'dub', title: '英文配音', desc: '生成英文配音，保留原画面和字幕' }, { id: 'both', title: '字幕＋配音', desc: '同时生成英文字幕和英文配音' }, { id: 'enhance', title: '高清增强', desc: '降噪、增强细节，或 AI 2×超分' }] as const;
    return <main className="workspace-page cleanup-page">{!hideIntro && <div className="page-intro"><span className="eyebrow">02 / REPAIR & LANGUAGE</span><h1>{t("留下画面，")}<em>{t("换一种表达。")}</em></h1><p>{t("去掉字幕和水印，或换成英文字幕、英文配音，按需要选择。")}</p></div>}
    <div className="cleanup-layout"><section className={`studio-panel cleanup-source ${dragging ? 'is-dragging' : ''}`} onDragOver={e => { e.preventDefault(); if (!busy)
        setDragging(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node))
        setDragging(false); }} onDrop={e => { e.preventDefault(); setDragging(false); if (!native)
        select(e.dataTransfer.files[0]); }}>
      <div className="section-label"><span>{t("视频与选区")}</span><ShieldCheck size={17}/></div>
      <input ref={input} hidden type="file" accept="video/*,.mp4,.mov,.mkv,.webm" onChange={e => select(e.target.files?.[0])}/>
      {dragging && <div className="cleanup-drop-indicator" role="status"><Upload size={28}/>{t("松开即可导入视频")}</div>}
      {!file ? <button className="cleanup-upload" disabled={busy} onClick={() => void pickSource()}><Upload size={30}/><strong>{t("选择视频")}</strong><span>{native ? t("或将视频拖入这里") : (native ? t("支持拖入 · 500 MB 以内 · 原文件保持不变") : t("可拖入 · 最大 500 MB"))}</span></button> : <>
        <div className="cleanup-file"><strong title={file.name}>{file.name}</strong><button className="quiet-button" disabled={busy} onClick={() => void pickSource()}><RotateCcw size={14}/>{t("更换视频")}</button></div>
        <div className={`cleanup-preview-layout ${showRegions ? 'with-tools' : ''}`} style={{ maxWidth: size.width ? Math.min(850, 450 * size.width / size.height) + (showRegions ? 192 : 0) : undefined }}><div className="cleanup-video-column"><div className="cleanup-video-stage" ref={stage}><div className="cleanup-view" style={{ maxWidth: size.width ? Math.min(850, 450 * size.width / size.height) : 850, aspectRatio: size.width ? `${size.width}/${size.height}` : '16/9', ...(fittedWidth ? { width: fittedWidth, height: fittedWidth * size.height / size.width, maxWidth: '100%' } : {}) }}>
          <video ref={video} src={url} muted playsInline preload="auto" onLoadedMetadata={e => { const v = e.currentTarget; if (!Number.isFinite(v.duration) || !v.videoWidth) {
            setError(t("无法读取视频信息，请先转换为 MP4"));
            return;
        } setSize({ width: v.videoWidth, height: v.videoHeight, duration: v.duration }); setEnd(Math.min(native ? v.duration : mode === 'translate' ? 60 : v.duration, v.duration)); }} onError={() => setError(t("无法预览该视频格式，请先转换为 MP4"))}/>
          {following && liveFrame && <img className="cleanup-live-frame" src={liveFrame} alt={t("正在生成的实际修复画面")}/>}
          {following && <span className="cleanup-follow-label">{liveFrame ? t("已修复画面") : t("原片 · 跟随处理进度")} · {time.toFixed(1)}{t("秒")}</span>}
          {showRegions && <div className="cleanup-select" role="group" aria-label={t("在视频上拖动框选字幕或水印区域")} onPointerDown={down} onPointerMove={drag} onPointerUp={() => { origin.current = null; }} onPointerCancel={() => { origin.current = null; }} onLostPointerCapture={() => { origin.current = null; }}>
            {regions.map((r, index) => <div key={index} data-region={index} className={`cleanup-rectangle ${index === active ? 'active' : ''} ${effectiveRegions.includes(r) && regionActiveSafe(r, time) ? '' : 'preserved'}`} style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.width * 100}%`, height: `${r.height * 100}%` }}><span>{t("区域")}{index + 1}{!effectiveRegions.includes(r) ? t(" · 保留") : !regionActiveSafe(r, time) ? t(" · 此时不处理") : ''}</span>{index === active && RESIZE_HANDLES.map(handle => <button key={handle} type="button" className={`cleanup-resize-handle handle-${handle}`} data-resize={handle} disabled={busy} aria-label={t("调整区域 {0} {1}", [index + 1, RESIZE_LABELS[handle]])} title={t("拖动{0}调整大小", [RESIZE_LABELS[handle]])} onKeyDown={e => resizeKey(e, handle, index)}/>)}</div>)}
          </div>}
        </div></div>        <label className="cleanup-timeline">{t("预览位置")}<span>{time.toFixed(1)} / {size.duration.toFixed(1)}{t("秒")}</span><input type="range" min={0} max={Math.max(0, size.duration - .02)} step={.1} value={time} disabled={busy || !ready} onChange={e => { const next = Number(e.target.value); setTime(next); setPreview(''); if (video.current)
            video.current.currentTime = next; }}/></label>
        {showRegions && region && <ToolOptions native={native} className="cleanup-coordinate-details" title={<>{t("精确调整当前选区")}</>}><div className="cleanup-coordinates">{(['x', 'y', 'width', 'height'] as const).map((key, i) => <label key={key}>{[t("左侧"), t("顶部"), t("宽度"), t("高度")][i]} %<input type="number" min={0} max={100} step={.1} disabled={busy} value={Number((region[key] * 100).toFixed(1))} onChange={e => changeRegion({ ...region, [key]: Number(e.target.value) / 100 })}/></label>)}</div></ToolOptions>}</div>{showRegions && <aside className="cleanup-region-tools" aria-label={t("修补选区工具")}><button className="add-region-button" disabled={busy || regions.length >= MAX_REPAIR_REGIONS} onClick={addRegion}><Plus size={18}/>{t("添加去除区域")}</button><small>{t("选区")}{regions.length} / {MAX_REPAIR_REGIONS}</small><div className="cleanup-region-list">{regions.map((_r, index) => <div key={index} className={active === index ? 'selected' : ''}><button disabled={busy} aria-pressed={active === index} onClick={() => setActive(index)}>{t("区域")}{index + 1}</button><button disabled={busy} aria-label={t("删除区域 {0}", [index + 1])} onClick={() => removeRegion(index)}><Trash2 size={13}/></button></div>)}</div>
          {native ? <button className="quiet-button region-settings-button" disabled={!region || busy} onClick={() => setRegionOpen(true)}><Settings2 size={14}/>{t("设置时间 / 范围")}</button> : regionSettings}
          <p className="cleanup-region-help">{t("拖动选框，调整要去除的位置。")}</p></aside>}</div>

      </>}
      {preview && !native && <div className="cleanup-preview"><div className="section-label"><span>{t("当前帧处理效果")}</span><button className="icon-button" aria-label={t("关闭预览")} onClick={() => setPreview('')}><X size={15}/></button></div><img src={preview} alt={t("所选区域修补后的当前帧")}/></div>}
    </section><aside className="studio-panel cleanup-options" data-mode={mode}><div className="cleanup-inspector-body"><div className="cleanup-simple-heading"><strong>{t("处理视频")}</strong>{native && <button className="secondary-button compact-button" onClick={() => setHistoryOpen(true)}><History size={14}/>{t("历史")}</button>}</div><div className="cleanup-main-goals" role="group" aria-label={t("处理类型")}>{[{ id: 'repair', title: t("去除内容") }, { id: 'enhance', title: t("高清增强") }, { id: 'language', title: t("字幕配音") }].map(item => <button key={item.id} disabled={busy} aria-pressed={item.id === 'language' ? mode === 'translate' : goal === item.id} onClick={() => chooseGoal(item.id === 'language' ? 'subtitles' : item.id as ProcessingGoal)}>{item.title}</button>)}</div>
        {mode === 'translate' && <div className="translation-options">{!native && subtitles && <small>{t("字幕输出最高 720p · 24 帧")}</small>}<div className="language-toggles"><label><input type="checkbox" checked={subtitles} disabled={busy || subtitles && !dub} onChange={e => chooseGoal(e.target.checked ? (dub ? 'both' : 'subtitles') : 'dub')}/>{t("英文字幕")}</label><label><input type="checkbox" checked={dub} disabled={busy || dub && !subtitles} onChange={e => chooseGoal(e.target.checked ? (subtitles ? 'both' : 'dub') : 'subtitles')}/>{t("英文配音")}</label></div>{dub && <p className="language-audio-note">{(native ? t("英文配音将替换原声音及背景音乐。") : t("配音会替换原声和背景音乐。"))}</p>}
        {dub && <label>{t("英文配音")}<Select aria-label={t("英文配音")} value={voice} disabled={busy} onChange={e => { setVoice(e.target.value); invalidate(); }}><option value="af_heart">{t("英文女声")}</option><option value="am_michael">{t("英文男声")}</option></Select></label>}
        </div>}
      <div className="enhancement-options">{mode !== 'enhance' && <label><input type="checkbox" checked={enhancement !== 'off'} disabled={busy} onChange={e => { setEnhancement(e.target.checked ? 'natural' : 'off'); invalidate(); }}/>{t("同时增强画质")}</label>}{enhancement !== 'off' && <><label>{t("增强方式")}<Select aria-label={t("高清增强方式")} value={enhancement} disabled={busy} onChange={e => { setEnhancement(e.target.value as 'natural' | 'ai2x'); invalidate(); }}><option value="natural">{t("自然增强")}</option><option value="ai2x" disabled={native && !hdSupport.supported}>{t("AI 放大 2 倍")}</option></Select></label>{enhancement === 'natural' ? <ToolOptions native={native} className="enhancement-details" title={<>{t("输出设置")}</>}><label>{t("输出尺寸")}<Select aria-label={t("高清输出尺寸")} value={enhancementSize} disabled={busy} onChange={e => { setEnhancementSize(e.target.value as 'original' | '1080p'); invalidate(); }}><option value="original">{t("原尺寸")}</option><option value="1080p">{t("放大到 1080p")}</option></Select></label></ToolOptions> : <p>{t("放大 2 倍，适合低分辨率视频。")}</p>}{native && enhancement === 'ai2x' && !hdSupport.supported && <small>{uiMessage(hdSupport.reason)}</small>}</>}</div>
      {wantsRepair && mode !== 'subtitle-track' && <ToolOptions native={native} className="repair-methods" title={<>{t("修复设置")}</>}><label>{t("修补方式")}<Select aria-label={t("修补方式")} value={mode === 'ai' ? 'ai' : repairMethod} disabled={busy} onChange={e => { const next = e.target.value as 'quick' | 'ai'; setRepairMethod(next); if (goal === 'repair')
        setMode(next); invalidate(); }}><option value="quick">{t("快速修补")}</option><option value="ai">{t("AI 精细修复")}</option></Select></label><p>{(mode === 'ai' || repairMethod === 'ai') ? (native ? t("优先使用 Mac 原生加速，按选区时间修复。") : t("按选区修复。")) : (native ? t("快速修补根据周围像素填补，适合背景简单、位置固定的文字和水印。") : t("适合简单背景、固定位置。"))}</p></ToolOptions>}
      {(mode === 'ai' || mode === 'translate') && <ToolOptions native={native} className="processing-range" title={<>{t("处理范围")}<span>{start === 0 && end >= size.duration - .001 ? t("整段视频") : t("{0}–{1} 秒", [start.toFixed(1), end.toFixed(1)])}</span></>}><div className="range-heading"><strong>{t("处理范围")}</strong><button className="quiet-button" disabled={busy || !ready} onClick={() => { setStart(0); setEnd(Math.min(size.duration, native ? size.duration : 60)); invalidate(); }}>{native ? t("整段视频") : t("前 60 秒")}</button></div><div className="cleanup-range"><label>{t("开始（秒）")}<input type="number" min={0} step={.1} value={start} disabled={busy} onChange={e => { setStart(Number(e.target.value)); setRangeNotice(''); invalidate(); }}/></label><label>{t("结束（秒）")}<input type="number" min={0} max={size.duration} step={.1} value={end} disabled={busy} onChange={e => { setEnd(Number(e.target.value)); setRangeNotice(''); invalidate(); }}/></label></div>{native && <p>{t("仅处理指定时间段。")}</p>}</ToolOptions>}
      {!native && mode === 'translate' && <p className="cleanup-capacity-note">{(native ? t("网页语音处理每次最多 60 秒、200 MB；完整视频请使用桌面版。") : t("每次最多 60 秒 · 200 MB"))}</p>}
      {((mode === 'ai' || mode === 'translate' && wantsRepair && repairMethod === 'ai' || enhancement === 'ai2x') && !native) && <div className="cleanup-desktop-notice"><Monitor size={22}/><strong>{enhancement === 'ai2x' ? t("AI 2×高清增强需要桌面版") : t("AI 画面修复需要桌面版")}</strong>{enhancement === 'ai2x' && <p>{t("需要支持的 macOS 26 设备。")}</p>}<a className="primary-button" href={`https://github.com/evanpanan/qingying/releases/download/v${release.version}/LightVid_${release.version}_aarch64.pkg`} download><Download size={16}/>{t("下载 macOS 版")}</a></div>}
      <ToolOptions native={native} className="cleanup-advanced" title={<>{t("更多工具")}</>}>{native && <p>{t("AI 填补可能有痕迹或帧间闪烁；桌面字幕合成保留原尺寸与帧率；网页合成最高 720p / 24 帧。仅换配音且不修补画面时保留原画质。机器翻译与时间可能有误，请检查结果。")}</p>}<button className="quiet-button" disabled={busy} onClick={() => { chooseGoal('subtitle-track'); }}>{t("移除独立字幕轨")}</button><p>{(native ? t("只删除可开关的字幕轨，不清除烧录在画面上的文字。") : t("仅移除可开关字幕。"))}</p></ToolOptions>
      {mode === 'subtitle-track' && <p className="cleanup-note">{(native ? t("当前任务：移除独立字幕轨，画面和声音保持不变。") : t("画面和声音不变。"))}</p>}
      </div><div className="cleanup-action-dock">{native && !nativeResult && !result && <p className="task-summary">{t(goalItems.find(item => item.id === goal)?.title || '移除字幕轨')}{regions.length && mode !== 'subtitle-track' ? t(" ＋ 清除 {0} 个选区", [regions.length]) : ''}{enhancement !== 'off' && goal !== 'enhance' ? t(" ＋ 高清增强") : ''}</p>}{!nativeResult && !result && trialEstimate && <small>{t(trialEstimate)}</small>}{native && ready && !nativeResult && !result && mode !== 'translate' && mode !== 'subtitle-track' && <button className="quiet-button try-repair-button" disabled={busy || !!blocked} onClick={() => void tryClip()}>{t("预览 3 秒")}</button>}{ready && <small className="output-specification">{size.width} × {size.height} · {native ? t("原帧率") : t("浏览器合成")}</small>}{error && <p className="tool-error" role="alert">{uiError(error)}</p>}{status && !nativeResult && !result && <p className="cleanup-status" role="status">{uiMessage(status)}</p>}
      {rangeNotice && <p className="cleanup-range-notice" role="status">{t(rangeNotice)}</p>}
      {!busy && blocked && (native || file) && <div id="cleanup-blocked" className="cleanup-blocked"><p>{t(blocked)}</p>{ready && mode === 'translate' && Number.isFinite(rangeLimit) && end - start > rangeLimit + .001 && <button className="quiet-button" onClick={() => { invalidate(); normalizeRange(); }}>{t("调整为")}{rangeLimit}{t("秒")}</button>}</div>}
      {busy && <><TaskTiming busy={busy} progress={progress} stage={uiMessage(status)}/><progress max={100} value={progress} aria-label={t("处理进度")}/><small>{progress}%</small><button className="quiet-button" onClick={() => { abort.current?.abort(); setStatus(t("正在停止当前操作…")); }}>{t("停止当前操作")}</button></>}
      {!nativeResult && !result && !(mode === 'ai' && !native) && <div className="cleanup-buttons">{mode !== 'translate' && mode !== 'subtitle-track' && <button className="quiet-button" disabled={busy || !ready || !!enhancementError || mode !== 'enhance' && !validRegions(regions)} onClick={() => void showPreview()}>{t("预览当前帧")}</button>}<button className="primary-button" disabled={busy || !!blocked} aria-describedby={blocked && (native || file) ? 'cleanup-blocked' : undefined} onClick={() => void exportVideo()}><Eraser size={17}/>{busy ? t("处理中…") : mode === 'translate' ? (subtitles ? (dub ? t("生成英文字幕与配音") : t("生成英文字幕")) : t("生成英文配音")) : mode === 'enhance' ? t("高清增强并导出") : t("开始处理")}</button></div>}
      {nativeResult && <div className="completed-result"><strong>{t("处理完成 · 已保存在本机")}</strong><div className="result-record-actions"><button className="quiet-button" onClick={() => void invoke('library_action', { id: nativeResult, action: 'open' }).catch(e => setError(String(e)))}>{t("打开视频")}</button><button className="quiet-button" onClick={() => void invoke('library_action', { id: nativeResult, action: 'reveal' }).catch(e => setError(String(e)))}>{t("所在文件夹")}</button></div><ToolOptions native={native} className="completed-next" title={<>{t("继续处理")}</>}><ContinueActions recordId={nativeResult} name={(file?.name.replace(/\.[^.]+$/, '') || t("视频")) + t("_处理后.mp4")}/></ToolOptions></div>}
      {nativeResult && <button className="primary-button" onClick={() => void run(async () => { if (await desktop.save(nativeResult, `${file?.name.replace(/\.[^.]+$/, '')}_${mode === 'translate' ? 'english' : 'repaired'}.mp4`))
        setStatus(t("处理视频已保存")); })}><Download size={17}/>{t("另存为")}</button>}
      {result && <ToolOptions native={native} className="completed-next" title={<>{t("继续处理")}</>}><ContinueActions url={result} name={(file?.name.replace(/\.[^.]+$/, '') || t("视频")) + t("_处理后.mp4")}/></ToolOptions>}
      {(result || nativeResult) && <button className="quiet-button" onClick={() => { setResult(''); setNativeResult(''); setStatus(''); }}>{t("重新处理")}</button>}
      {result && <a className="primary-button" href={localizedPath(result)} download={`${file?.name.replace(/\.[^.]+$/, '')}_${mode === 'translate' ? 'english' : 'repaired'}.mp4`}><Download size={17}/>{t("保存处理后的视频")}</a>}
      {srt && <button className="quiet-button" onClick={() => { const url = URL.createObjectURL(new Blob([srt], { type: 'text/plain' })); const a = document.createElement('a'); a.href = url; a.download = 'english.srt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); }}><Download size={14}/>{t("下载英文字幕 SRT")}</button>}
    </div></aside></div>{trial && <WorkbenchPanel title={t("原片与试修对比")} onClose={() => setTrial(null)}><RepairComparison original={url} result={trial.url} start={trial.start}/></WorkbenchPanel>}{!native && <ResultHistory version={historyVersion}/>}{native && historyOpen && <WorkbenchPanel title={t("处理历史")} onClose={() => setHistoryOpen(false)}><ResultHistory version={historyVersion}/></WorkbenchPanel>}{native && regionOpen && <WorkbenchPanel title={t("选区 {0} 设置", [active + 1])} onClose={() => setRegionOpen(false)}>{regionSettings}{region && <div className="cleanup-coordinates">{(['x', 'y', 'width', 'height'] as const).map((key, i) => <label key={key}>{[t("左侧"), t("顶部"), t("宽度"), t("高度")][i]} %<input type="number" min={0} max={100} step={.1} disabled={busy} value={Number((region[key] * 100).toFixed(1))} onChange={e => changeRegion({ ...region, [key]: Number(e.target.value) / 100 })}/></label>)}</div>}</WorkbenchPanel>}{native && preview && <WorkbenchPanel title={t("修补预览")} onClose={() => setPreview('')}><img className="workbench-preview-image" src={preview} alt={t("所选区域修补后的当前帧")}/></WorkbenchPanel>}
  </main>;
}
