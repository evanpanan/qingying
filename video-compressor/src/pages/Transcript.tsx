import { useTranscriptWorkspace } from '../lib/use-transcript-workspace'
import { clearTranscriptWorkspace } from '../lib/transcript-workspace'
import {uiError} from '../i18n/core'
import {t,uiLabel,uiMessage} from '../i18n/core'
import { beginFeature } from '../lib/product-analytics';
import ProcessingStatus, { ThinkingDots, TextSkeleton } from '../components/ProcessingStatus';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Upload, X, History } from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';
import { errorMessage } from '../lib/error-message';
import { isTauri } from '../lib/env';
import { DesktopRepair, type RepairFile } from '../lib/desktop-repair';
import { useDesktopVideoDrop } from '../lib/desktop';
import { useDesktopTask } from '../lib/desktop-tasks';
import { useToolSource } from '../lib/tool-source';
import { transcribeVideo, type TranscriptResult } from '../lib/transcript';
import WorkbenchPanel from '../components/WorkbenchPanel';
import TranscriptEditor from '../components/TranscriptEditor';
import TaskTiming from '../components/TaskTiming';
import { rememberTranscript, transcriptHistory } from '../lib/transcript-history';
import Select from '../components/Select';
import './transcript.css';
export default function Transcript({ active = true, hideIntro = false }: {
    active?: boolean;
    hideIntro?: boolean;
}) {
    const native = isTauri(), [desktop] = useState(() => new DesktopRepair()), [file, setFile] = useState<RepairFile | null>(null), [url, setUrl] = useState(''), [duration, setDuration] = useState(0), [busy, setBusy] = useState(false), [progress, setProgress] = useState(0), [status, setStatus] = useState(''), [error, setError] = useState(''), [result, setResult] = useState<TranscriptResult | null>(null), [records, setRecords] = useState(transcriptHistory), [drag, setDrag] = useState(false), [resultName, setResultName] = useState('视频文案'), [language, setLanguage] = useState('auto'), [historyOpen, setHistoryOpen] = useState(false), [recordId, setRecordId] = useState<number | false>(false);
    const [animateResult, setAnimateResult] = useState(false);
    const [draftText, setDraftText] = useState('');
    const [draftRows, setDraftRows] = useState<TranscriptResult['rows']>([]);
    const input = useRef<HTMLInputElement>(null), video = useRef<HTMLVideoElement>(null), controller = useRef<AbortController | null>(null);
    const snapshot = useMemo(()=>({title:resultName,result:result || (draftText || draftRows.length ? {text:draftText || draftRows.map(row=>row.text).join('\n'),rows:draftRows,srt:''} : null),recordId,view:'transcript' as const,language,partial:!result && Boolean(draftText || draftRows.length)}),[resultName,result,draftText,draftRows,recordId,language]);
    const persistWorkspace = useTranscriptWorkspace('local',snapshot,saved=>{setResult(saved.result);setResultName(saved.title);setRecordId(saved.recordId);setLanguage(saved.language);setAnimateResult(false);if(saved.partial)setStatus('已停止提取');});
    useDesktopTask(busy, 'transcribe', status || '提取文案', progress);
    useEffect(() => () => { controller.current?.abort(); desktop.dispose(); }, [desktop]);
    useEffect(() => () => { if (url.startsWith('blob:'))
        URL.revokeObjectURL(url); }, [url]);
    function loaded(next: RepairFile, source: string) { clearTranscriptWorkspace('local'); setDraftRows([]);setDraftText(''); setFile(next); setUrl(source); setDuration(0); setResult(null); setError(''); setStatus(''); setProgress(0); setRecordId(false); }
    function choose(next?: File) { if (!next || busy)
        return; if (!next.type.startsWith('video/') && !/\.(mp4|mov|mkv|webm|m4v|avi)$/i.test(next.name)) {
        setError('请选择视频文件');
        return;
    } if (!native && next.size > 200 * 1024 * 1024) {
        setError('网页版支持 200 MB 以内视频，大文件请用桌面版');
        return;
    } desktop.dispose(); loaded(next, URL.createObjectURL(next)); }
    async function importNative(path: string) { if (busy)
        return; const c = new AbortController(); controller.current = c; setBusy(true); setError(''); setStatus('正在导入视频…'); try {
        const value = await desktop.open(path, c.signal);
        loaded(value.file, value.url);
    }
    catch (e) {
        setError(errorMessage(e));
    }
    finally {
        setBusy(false);
    } }
    async function pick() { if (!native) {
        input.current?.click();
        return;
    } try {
        const path = await open({ multiple: false, filters: [{ name: '视频', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'] }] });
        if (typeof path === 'string')
            await importNative(path);
    }
    catch (e) {
        setError(errorMessage(e));
    } }
    useDesktopVideoDrop(active && !busy, files => { if (typeof files[0]?.file === 'string')
        void importNative(files[0].file); }, { tool: 'transcribe', hover: setDrag, invalid: () => setError('请拖入一个视频文件') });
    useToolSource('transcribe', active && !busy, source => { if (typeof source.file === 'string')
        void importNative(source.file);
    else
        choose(source.file); });
    useEffect(() => { const changed = () => setRecords(transcriptHistory()); window.addEventListener('lightvid:transcripts-change', changed); return () => window.removeEventListener('lightvid:transcripts-change', changed); }, []);
    async function run() { if (busy || !file || !duration)
        return; const finish = beginFeature('transcribe_local'); const c = new AbortController(); controller.current = c; setBusy(true); setAnimateResult(true); setDraftRows([]); setDraftText(''); setRecordId(false); setError(''); setResult(null); setProgress(1); setStatus('正在准备语音…'); try {
        const report = (n: number, text: string, rows?: TranscriptResult['rows'], textDraft?:string) => { if(textDraft!==undefined){setDraftText(textDraft);persistWorkspace({result:textDraft?{text:textDraft,rows:[],srt:'',timing:'none'}:null,partial:true});} setProgress(previous=>Math.max(previous,n)); setStatus(text); if (rows)
            setDraftRows(rows); };
        const value = { title: file.name, result: native ? JSON.parse(await desktop.run(file, 'transcribe', [], 16, 16, 0, duration, 0, false, (n, text, meta) => report(n, text, meta?.rows), c.signal, { speechLanguage: language }) as string) : await transcribeVideo(file as File, duration, c.signal, report, language) };
        c.signal.throwIfAborted();
        setResult(value.result);
        setResultName(value.title);
        const id=rememberTranscript(value.title,value.result);setRecordId(id);persistWorkspace({title:value.title,result:value.result,recordId:id,partial:false});
        setProgress(100);
        setStatus('文案已提取');
        finish('success');
    }
    catch (e) {
        finish(c.signal.aborted ? 'cancelled' : 'failed');
        setError(c.signal.aborted ? '已停止提取' : errorMessage(e));
        setStatus('');
    }
    finally {
        setBusy(false);
    } }
    const historyContent = <section className="transcript-history"><div><h2><History size={16}/>{t("最近文案")}</h2><button className="quiet-button" disabled={busy} onClick={() => { setRecords([]); localStorage.removeItem('lightvid-transcripts'); window.dispatchEvent(new Event('lightvid:transcripts-change')); }}>{t("清除记录")}</button></div>{records.map(item => <button key={item.id} disabled={busy} onClick={() => { desktop.dispose(); setFile(null); setUrl(''); setAnimateResult(false); setResult(item.result); setResultName(item.name); setRecordId(item.id); setHistoryOpen(false); }}><strong>{uiLabel(item.name)}</strong><span>{item.date}</span></button>)}</section>;
    return <main className="workspace-page transcript-page"><button className="quiet-button transcript-back" onClick={() => { window.dispatchEvent(new CustomEvent('lightvid:navigate', { detail: 'download' })); window.location.hash = 'download'; }}>{t("← 返回视频下载")}</button>{!hideIntro && <div className="page-intro"><span className="eyebrow">VIDEO TO TEXT</span><h1>{t("把声音，")}<em>{t("变成文字。")}</em></h1><p>{t("本地视频提取 · 最近文案")}</p></div>}<div className="transcript-layout"><section className="studio-panel transcript-source" data-dragging={drag} onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={e => { e.preventDefault(); setDrag(false); if (!native)
        choose(e.dataTransfer.files[0]); }}><input hidden type="file" accept="video/*,.mkv,.avi,.mov,.m4v" ref={input} onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }}/>{file ? <><div className="transcript-file"><strong>{file.name}</strong><button className="quiet-button" disabled={busy} onClick={() => void pick()}>{t("更换视频")}</button><button className="quiet-button" disabled={busy} onClick={() => { desktop.dispose(); setFile(null); setUrl(''); setDuration(0); }}>{t("移除视频")}</button></div><video ref={video} src={url} controls preload="metadata" onLoadedMetadata={e => setDuration(e.currentTarget.duration)} onError={() => setError(t("无法读取视频，请使用 MP4 或 MOV 格式"))}/></> : <div className="transcript-link-entry"><Upload size={28}/><strong>{t("提取本地视频文案")}</strong><p>{t("选择视频，识别口播并校对字幕。")}</p><button className="primary-button" disabled={busy} onClick={() => void pick()}>{t("选择本地视频")}</button></div>}<label className="transcript-language">{t("视频语言")}<Select aria-label={t("视频语言")} value={language} disabled={busy} onChange={e => setLanguage(e.target.value)}><option value="auto">{t("自动识别")}</option><option value="chinese">{t("中文")}</option><option value="english">{t("英文")}</option></Select></label><div className="transcript-start"><button className="primary-button" disabled={busy || !file || !duration} onClick={() => void run()}>{busy ? <ThinkingDots /> : <FileText size={17}/>} {busy ? t("正在提取") : t("提取视频文案")}</button>{busy && <button className="quiet-button" onClick={() => controller.current?.abort()}><X size={15}/>{t("停止")}</button>}</div><small>{native ? t("本机语音识别 · 首次下载模型") : t("云端识别 · 仅上传音频")}{!native ? t(" · 视频 200 MB 以内") : ''}</small>{status && !busy && <p role="status">{uiMessage(status)}</p>}{busy && <><ProcessingStatus status={status} progress={progress}/><TaskTiming busy={busy} progress={0} stage={uiMessage(status)}/></>}{error && <p className="tool-error" role="alert">{uiError(error)}</p>}</section><section className="studio-panel transcript-result"><div className="transcript-result-heading"><h2>{t("视频文案")}</h2></div>{result || busy && (draftRows.length || draftText) ? <TranscriptEditor animate={animateResult} streaming={busy} result={result || { rows: draftRows, text: draftText || draftRows.map(row => row.text).join('\n'), srt: '' }} title={resultName} recordId={recordId} onChange={value=>{setResult(value);persistWorkspace({result:value,partial:false});}} onSeek={file ? time => { if (video.current) {
        video.current.currentTime = time;
        void video.current.play().catch(() => { });
    } } : undefined}/> : busy ? <TextSkeleton /> : <textarea aria-label={t("识别文案状态")} placeholder={t("识别结果会显示在这里")} disabled/>}</section></div>{native ? <><button className="quiet-button transcript-history-entry" onClick={() => setHistoryOpen(true)}><History size={14}/>{t("最近文案（")}{records.length}）</button>{historyOpen && <WorkbenchPanel title={t("最近文案")} onClose={() => setHistoryOpen(false)}>{historyContent}</WorkbenchPanel>}</> : records.length > 0 && historyContent}</main>;
}
