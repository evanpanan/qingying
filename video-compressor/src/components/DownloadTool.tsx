import { useTranscriptWorkspace } from '../lib/use-transcript-workspace'
import { clearTranscriptWorkspace } from '../lib/transcript-workspace'
import { readWorkspaceValue, writeWorkspaceValue } from '../lib/workspace-session'
import {downloadEntry} from '../lib/download-entry'
import { downloadFormatSize, estimateMp3Bytes } from '../lib/download-format-size'
import CreationEntry from './CreationEntry'
import TransferStatus from './TransferStatus'
import {downloadProblem} from '../lib/download-problem'
import type {TransferSample} from '../lib/transfer-status'
import {t,uiLabel} from '../i18n/core'
import { measureFeature, beginFeature } from '../lib/product-analytics';
import MobileVideoSave from './MobileVideoSave';
import { isMobileBrowser, prepareMobileVideo, getPreparedVideo, clearPreparedVideos } from '../lib/mobile-save';
import './desktop-settings.css';
import { openTool } from '../lib/tool-source';
import ProcessingStatus, { ThinkingDots } from './ProcessingStatus';
import ContinueActions from './ContinueActions';
import Select from './Select';
import LinkTranscript from './LinkTranscript';
import { rememberTranscript } from '../lib/transcript-history';
import WorkbenchPanel from './WorkbenchPanel';
import './download-tool.css';
import { useDesktopTask } from '../lib/desktop-tasks';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDown, ArrowUpRight, Check, Clipboard, Link2, X, FolderOpen, History, RotateCcw, Clock3, FileText } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { isTauri } from '../lib/env';
import { identifyPlatform, shareUrl, type DownloadData, type DownloadFormat } from '../lib/media';
import { errorMessage } from '../lib/error-message';
import { transcribeLink, type TranscriptResult } from '../lib/transcript';
import { formatElapsed } from '../lib/download-timing';
import { downloadMedia } from '../lib/download';
import { downloadWithRefresh } from '../lib/download-refresh';
import { readClipboard } from '../lib/desktop';
import { downloadRecord, loadDownloadHistory, saveDownloadHistory, subscribeDownloadHistory } from '../lib/download-history';
import { DownloadQueue, DOWNLOAD_CONCURRENCY, type DownloadJob } from '../lib/download-queue';
function normalizeNative(info: any, platformName: string): DownloadData {
    if (info?.lightvid_web_data && ['video', 'audio', 'image'].includes(info.lightvid_web_data.type))
        return info.lightvid_web_data as DownloadData;
    if (!info || ['playlist', 'multi_video'].includes(info._type))
        throw new Error('请使用单个作品链接');
    if (info.is_live)
        throw new Error('暂不支持持续录制直播，请使用已发布的作品');
    const source = info.formats?.length ? info.formats : [info];
    const video = source.some((f: any) => f.vcodec ? f.vcodec !== 'none' : ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi'].includes(f.ext));
    const formats: DownloadFormat[] = source.filter((f: any) => f.url?.startsWith('https://') && !f.has_drm && f.acodec !== 'none' &&
        ['https', 'http', undefined].includes(f.protocol)).map((f: any) => ({ id: String(f.format_id), label: f.format_note || (f.height ? `${f.height}p · ${f.ext}` : `原文件 · ${f.ext}`), url: f.url, ext: f.ext, audioOnly: f.vcodec === 'none', filesize: f.filesize, filesizeApprox: f.filesize_approx })).reverse();
    if (!video && !formats.length)
        throw new Error('未找到可下载的音视频，请换一条公开作品链接');
    return { title: info.title, author: info.uploader, platformName, type: video ? 'video' : 'audio', formats, url: formats[0]?.url };
}
let retainedDownload = '';
async function executeDownloadFile(job: DownloadJob, signal: AbortSignal, onProgress: (value: number) => void, onTransfer:(sample:TransferSample)=>void) {
    const input = job.input;
    if (input.native) {
        const unlisten = await listen<{
            task_id: string;
            progress: number | null;
            received?:number;total?:number;speed?:number;stage?:TransferSample["stage"];
        }>('download-progress', event => {
            if (event.payload.task_id === job.id) {
                if (signal.aborted)
                    void invoke('repair_cancel', { job: job.id });
                if(typeof event.payload.progress==='number'&&Number.isFinite(event.payload.progress))onProgress(event.payload.progress);
                if(event.payload.received!==undefined)onTransfer({received:event.payload.received,total:event.payload.total,speed:event.payload.speed,stage:event.payload.stage});
            }
        });
        const stop = () => { void invoke('repair_cancel', { job: job.id }).catch(() => { }); };
        signal.addEventListener('abort', stop, { once: true });
        try {
            signal.throwIfAborted();
            return await invoke<string>('native_download', { url: input.sourceUrl, taskId: job.id, outputFormat: input.outputFormat || 'original', mediaUrl: input.mediaUrl, sourceExt: input.sourceExt || input.ext, title: input.title, imageIndex: input.index, formatId: input.formatId, mediaType: input.type });
        }
        finally {
            signal.removeEventListener('abort', stop);
            unlisten();
        }
    }
    if (!input.mediaUrl)
        throw new Error('此作品请使用桌面版下载');
    let name = `${input.title.replace(/[\\/:*?"<>|\n\r]/g, '_').slice(0, 60)}${input.index === undefined ? '' : `_${input.index + 1}`}.${input.ext.replace(/[^a-z0-9]/gi, '')}`;
    let blob = await downloadWithRefresh(input, signal, media => downloadMedia(`/api/proxy?url=${encodeURIComponent(media)}`, signal, value => onProgress(input.outputFormat === 'mp3' ? Math.round(value * .85) : value), fetch, undefined, onTransfer), async () => {
        const response=await fetch('/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:input.sourceUrl}),signal});
        const json=await response.json().catch(()=>null);
        if(!response.ok||!json?.ok)throw Error(json?.error||'解析暂时不可用，请稍后重试');
        return json.data as DownloadData;
    },()=>onTransfer({received:0,stage:'retrying'}));
    signal.throwIfAborted();
    if (input.outputFormat === 'mp3') {
        onTransfer({received:blob.size,total:blob.size,stage:'processing'});
        const { convertVideoWasm } = await import('../lib/ffmpeg.wasm');
        const result = await convertVideoWasm(new File([blob], `source.${input.sourceExt || 'mp4'}`), 'mp3', value => onProgress(Math.min(99, 85 + Math.round(value * .14))), signal);
        blob = result;
    }
    signal.throwIfAborted();
    const imageExt: Record<string, string> = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' };
    const actualExt = imageExt[blob.type.split(';')[0] || ''];
    if (actualExt)
        name = name.replace(/\.[^.]+$/, `.${actualExt}`);
    if (input.type === 'video' && input.outputFormat !== 'mp3' && isMobileBrowser()) {
        const ready = prepareMobileVideo(blob, name);
        if (ready)
            return ready.url;
    }
    const objectUrl = URL.createObjectURL(blob);
    try {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
    }
    finally {
        if (input.type === 'video' && input.outputFormat !== 'mp3' && blob.size <= 200 * 1024 * 1024) {
            if (retainedDownload)
                URL.revokeObjectURL(retainedDownload);
            retainedDownload = objectUrl;
        }
        else
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    }
    return retainedDownload === objectUrl ? objectUrl : name;
}
async function executeDownload(job: DownloadJob, signal: AbortSignal, onProgress: (value: number) => void, onTransfer:(sample:TransferSample)=>void) { return measureFeature(job.input.outputFormat === 'mp3' || job.input.type === 'audio' ? 'download_audio' : job.input.type === 'image' ? 'download_image' : 'download_video', () => executeDownloadFile(job, signal, onProgress, onTransfer), signal); }
function rememberDownload(job: DownloadJob) {
    const item = downloadRecord(job.input.title, job.input.sourceUrl, job.timing);
    saveDownloadHistory([item, ...loadDownloadHistory().filter(i => i.url !== item.url)]);
}
export default function DownloadTool({ guidanceKey = 0, onWorkingChange, intent = 'download' }: {
    intent?: 'download' | 'transcript';
    guidanceKey?: number;
    onWorkingChange?: (value: boolean) => void;
}) {
    const [draftText, setDraftText] = useState('');
    const [draftRows, setDraftRows] = useState<TranscriptResult['rows']>([]);
    const [transcribing, setTranscribing] = useState(false), [transcript, setTranscript] = useState<TranscriptResult | null>(null), [transcriptStatus, setTranscriptStatus] = useState(''), [transcriptError, setTranscriptError] = useState(''), [transcriptProgress, setTranscriptProgress] = useState(0), [transcriptTitle, setTranscriptTitle] = useState(''), [resultView, setResultView] = useState<'media' | 'transcript'>('media'), [textLanguage, setTextLanguage] = useState('auto');
    const [transcriptRecord, setTranscriptRecord] = useState<number | false>(false);
    const transcriptAbort = useRef<AbortController | null>(null);
    const [input, setInput] = useState('');
    const incomingEntry = useRef(false);
    const [mediaDuration, setMediaDuration] = useState<{url: string; seconds: number} | null>(null);
    useEffect(() => {
        const source = isTauri() ? null : downloadEntry(window.location.search);
        setInput(source || readWorkspaceValue('download-input'));
        if (!source) return;
        incomingEntry.current = true; clearTranscriptWorkspace('download');
        writeWorkspaceValue('download-input', source);
        const entry = new URL(window.location.href);
        entry.searchParams.delete('url');
        window.history.replaceState(window.history.state, '', entry.pathname + entry.search + entry.hash);
    }, []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [data, setData] = useState<DownloadData | null>(null);
    const [parseMs, setParseMs] = useState<number | null>(null);
    const [clock, setClock] = useState(0);
    const [parseStarted, setParseStarted] = useState(0);
    const [selected, setSelected] = useState(0);
    const [outputFormat, setOutputFormat] = useState<'original' | 'mp3'>('original');
    const [queue] = useState(() => new DownloadQueue({ execute: executeDownload, onCompleted: rememberDownload }));
    const jobs = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot);
    const [history, setHistory] = useState(() => isTauri() ? loadDownloadHistory() : []);
    const [showHistory, setShowHistory] = useState(false);
    const [guided, setGuided] = useState(false);
    const requestRef = useRef<AbortController | null>(null);
    const [sourceUrl, setSourceUrl] = useState('');
    const fieldRef = useRef<HTMLTextAreaElement>(null);
    const snapshot = useMemo(() => ({input,sourceUrl,data,title:transcriptTitle,result:transcript || (draftText || draftRows.length ? {text:draftText || draftRows.map(row=>row.text).join('\n'),rows:draftRows,srt:''} : null),recordId:transcriptRecord,view:resultView,language:textLanguage,partial:!transcript && Boolean(draftText || draftRows.length),selected,outputFormat}),[input,sourceUrl,data,transcriptTitle,transcript,draftText,draftRows,transcriptRecord,resultView,textLanguage,selected,outputFormat]);
    const persistWorkspace = useTranscriptWorkspace('download',snapshot,saved=>{
        setInput(saved.input ?? ''); setSourceUrl(saved.sourceUrl ?? ''); setData(saved.data ?? null);
        setTranscript(saved.result); setTranscriptTitle(saved.title); setTranscriptRecord(saved.recordId);
        setResultView(saved.view); setTextLanguage(saved.language);
        setSelected(Number.isInteger(saved.selected) && saved.selected! >= 0 ? saved.selected! : 0);
        setOutputFormat(saved.outputFormat === 'mp3' ? 'mp3' : 'original');
        if(saved.partial)setTranscriptStatus('已停止提取');
    },()=>incomingEntry.current);
    const platform = identifyPlatform(input);
    const ticking = busy || jobs.some(job => job.status === 'downloading' || job.status === 'queued');
    useDesktopTask(ticking || transcribing, 'download', transcribing ? '提取视频文案' : busy ? '解析链接' : '下载文件', transcribing ? transcriptProgress : jobs.find(job => job.status === 'downloading')?.progress || 0);
    const working = busy || transcribing || Boolean(transcript) || Boolean(data) || jobs.some(job => ['downloading', 'queued'].includes(job.status));
    useEffect(() => onWorkingChange?.(working), [working, onWorkingChange]);
    useEffect(() => {
        if (!ticking)
            return;
        const timer = window.setInterval(() => setClock(performance.now()), 200);
        return () => window.clearInterval(timer);
    }, [ticking]);
    useEffect(() => () => { requestRef.current?.abort(); transcriptAbort.current?.abort(); queue.cancelAll(); }, [queue]);
    useEffect(() => { setHistory(loadDownloadHistory()); return subscribeDownloadHistory(() => setHistory(loadDownloadHistory())); }, []);
    useEffect(() => {
        const field = fieldRef.current;
        if (!guidanceKey || !field)
            return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const bounds = field.getBoundingClientRect();
        field.focus({ preventScroll: true });
        // Only bring an offscreen field into view; the desktop CTA points right.
        if (bounds.top < 100 || bounds.bottom > window.innerHeight - 24) {
            field.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
        }
        setGuided(true);
        const animation = reduced ? undefined : field.parentElement?.animate([
            { backgroundColor: '#f7f9f1', boxShadow: '0 0 0 0 #a6b79300' },
            { backgroundColor: '#e3edda', boxShadow: '0 0 0 6px #a6b79340', offset: 0.5 },
            { backgroundColor: '#f7f9f1', boxShadow: '0 0 0 0 #a6b79300' },
        ], { duration: 900, iterations: 2, easing: 'ease-in-out' });
        const timer = window.setTimeout(() => setGuided(false), 2200);
        return () => { animation?.cancel(); window.clearTimeout(timer); };
    }, [guidanceKey]);
    function replaceInput(value: string) {
        clearTranscriptWorkspace('download');
        writeWorkspaceValue('download-input', value);
        setInput(value);
        setData(null);
        setTranscript(null);
        setDraftRows([]); setDraftText('');
        setTranscriptRecord(false);
        setTranscriptError('');
        setTranscriptStatus('');
        setError('');
        setParseMs(null);
        setSourceUrl('');
        setResultView('media');
    }
    async function parse(sourceInput=input) {
        if (busy || transcribing)
            return;
        setResultView('media');
        setError('');
        setParseMs(null);
        let url: string;
        try {
            url = shareUrl(sourceInput);
        }
        catch (e) {
            setError((e as Error).message);
            return;
        }
        const finish = beginFeature('parse_link');
        const startedAt = performance.now();
        setParseStarted(startedAt);
        setClock(startedAt);
        setParseMs(null);
        if (fieldRef.current)
            fieldRef.current.scrollTop = 0;
        setBusy(true);
        setData(null);
        setSelected(0);
        setOutputFormat('original');
        setSourceUrl(url);
        const controller = new AbortController();
        requestRef.current = controller;
        const timeout = window.setTimeout(() => controller.abort(), 55000);
        try {
            let result: DownloadData;
            if (isTauri()) {
                const info: any = await invoke('native_extract', { url });
                result = normalizeNative(info, platform?.name || info.extractor_key || new URL(url).hostname);
            }
            else {
                const response = await fetch('/api/extract', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url }), signal: controller.signal,
                });
                const json = await response.json().catch(() => null);
                if (!response.ok || !json?.ok)
                    throw new Error(json?.error || '解析暂时不可用，请稍后重试');
                result = json.data;
            }
            setData(result);
            finish('success');
        }
        catch (e) {
            finish(controller.signal.aborted ? 'cancelled' : 'failed');
            setError(e instanceof Error && e.name === 'AbortError' ? '解析超时，请稍后重试或使用桌面版' : errorMessage(e, '解析失败，请稍后重试'));
        }
        finally {
            clearTimeout(timeout);
            setParseMs(performance.now() - startedAt);
            setBusy(false);
        }
    }
    function rememberResult(title: string, result: TranscriptResult) { const id = rememberTranscript(title, result); setTranscriptRecord(id); persistWorkspace({title,result,recordId:id,view:'transcript',partial:false}); return id; }
    async function extractText(sourceInput = input) {
        if (busy || transcribing)
            return;
        let source: string;
        try {
            source = shareUrl(sourceInput);
        }
        catch (e) {
            setError(errorMessage(e));
            return;
        }
        const c = new AbortController();
        transcriptAbort.current = c;
        setTranscribing(true);
        setDraftRows([]); setDraftText('');
        setTranscriptRecord(false);
        setTranscript(null);
        setTranscriptError('');
        setTranscriptStatus('正在解析视频链接…');
        setTranscriptProgress(1);
        setTranscriptTitle('');
        setResultView('transcript');
        setError('');
        try {
            const value = await transcribeLink(source, textLanguage, c.signal, (n, text, rows, textDraft) => { if(textDraft!==undefined){setDraftText(textDraft);persistWorkspace({result:textDraft?{text:textDraft,rows:[],srt:'',timing:'none'}:null,partial:true,view:'transcript'});} setTranscriptProgress(previous=>Math.max(previous,n)); setTranscriptStatus(text); if (rows)
                setDraftRows(rows); }, sourceUrl === source ? data ?? undefined : undefined);
            c.signal.throwIfAborted();
            setTranscript(value.result);
            setTranscriptTitle(value.title);
            setTranscriptProgress(100);
            setTranscriptStatus(rememberResult(value.title, value.result) ? '文案已提取，已保存在最近文案' : '文案已提取，请复制或导出保存');
        }
        catch (e) {
            setDraftRows([]); setDraftText('');
            setTranscriptError(c.signal.aborted ? '已停止提取' : errorMessage(e));
            setTranscriptStatus('');
        }
        finally {
            setTranscribing(false);
        }
    }
    function save(url?: string, ext = 'mp4', index?: number) {
        if (!data)
            return;
        const native = isTauri();
        const type = outputFormat === 'mp3' && data.type !== 'image' ? 'audio' : data.type === 'image' ? 'image' : data.type === 'video' && (native || !current?.audioOnly) ? 'video' : 'audio';
        const mergeVideo = native && data.type === 'video' && current?.audioOnly && outputFormat === 'original';
        queue.enqueue({ sourceUrl, formatId: outputFormat === 'mp3' ? audioSource?.id : mergeVideo ? undefined : current?.id, title: data.title || '视频', type, mediaUrl: outputFormat === 'mp3' && data.type !== 'image' ? audioSource?.url : mergeVideo ? undefined : url, ext: outputFormat === 'mp3' && data.type !== 'image' ? 'mp3' : mergeVideo ? 'mp4' : ext, sourceExt: outputFormat === 'mp3' ? audioSource?.ext : ext, outputFormat: data.type === 'image' ? 'original' : outputFormat, index, native, parseMs: parseMs ?? undefined });
    }
    const formats = data?.formats?.length ? data.formats : data?.url ? [{ id: 'original', label: '原文件', url: data.url, ext: data.type === 'audio' ? 'm4a' : 'mp4' }] : [];
    const current = formats[selected];
    const audioSource = formats.find(f => f.audioOnly) || current;
    const selectedFormatId = outputFormat === 'mp3' ? audioSource?.id : isTauri() && data?.type === 'video' && current?.audioOnly ? undefined : current?.id;
    const currentJob = jobs.find(job => job.input.formatId === selectedFormatId && job.input.sourceUrl === sourceUrl && job.input.mediaUrl === (outputFormat === 'mp3' ? audioSource?.url : isTauri() && data?.type === 'video' && current?.audioOnly ? undefined : current?.url) && (job.input.outputFormat || 'original') === outputFormat && ['queued', 'downloading'].includes(job.status));
    const mobileVideo = !isTauri() && isMobileBrowser() && data?.type === 'video' && outputFormat !== 'mp3';
    const preparedJob = mobileVideo ? [...jobs].reverse().find(job => job.status === 'done' && job.input.formatId === selectedFormatId && job.input.sourceUrl === sourceUrl && job.input.mediaUrl === current?.url && job.input.outputFormat !== 'mp3' && getPreparedVideo(job.output)) : undefined;
    const running = jobs.filter(job => job.status === 'downloading').length;
    const waiting = jobs.filter(job => job.status === 'queued').length;
    const historyContent = <div className="download-history">{history.length ? history.map((item) => <button key={item.url} disabled={busy} onClick={() => { replaceInput(item.url); setShowHistory(false); fieldRef.current?.focus(); }}><span className="history-item-copy"><strong>{item.title}</strong>{item.timing && <small>{t("解析")}{formatElapsed(item.timing.parseMs ?? 0)}{t("· 下载")}{formatElapsed(item.timing.downloadMs ?? 0)}{t("· 合计")}{formatElapsed(item.timing.totalMs ?? 0)}</small>}</span><small>{item.date}</small><ArrowUpRight size={16}/></button>) : <p>{t("还没有记录，保存第一个视频后会出现在这里。")}</p>}{history.length > 0 && <button className="quiet-button" onClick={() => saveDownloadHistory([])}>{t("清除记录")}</button>}</div>;
    return (<div className="download-tool"><div className="download-compose">
      {guided && <span key={guidanceKey} className="sr-only" role="status">{t("请在视频分享链接输入框中粘贴链接。")}</span>}
      <label className="sr-only" htmlFor="share-link">{t("视频分享链接")}</label>
      <div className="link-field" data-guided={guided ? 'true' : 'false'}>
        <Link2 size={22}/>
        <textarea id="share-link" ref={fieldRef} value={input} disabled={busy || transcribing} onChange={(e) => replaceInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        void (intent === 'transcript' ? extractText() : parse());
    } }} placeholder={t("粘贴视频链接，或整段分享文案…")} rows={2}/>
        <div className="link-field-actions"><button className="link-paste-button" aria-label={t("粘贴")} title={t("粘贴")} disabled={busy || transcribing} onClick={async () => { try {
        replaceInput(await readClipboard());
        fieldRef.current?.focus();
    }
    catch {
        setError(t("未允许读取剪贴板，请直接粘贴链接"));
    } }}><Clipboard size={17}/></button>
        {input && !busy && !transcribing && <button className="icon-button" aria-label={t("清空链接")} onClick={() => { replaceInput(''); fieldRef.current?.focus(); }}><X size={18}/></button>}</div>
      </div>
      <div className="tool-actions download-primary-actions">
        <button className={intent === 'transcript' ? 'secondary-button extract-link-button' : 'primary-button'} disabled={busy || transcribing} onClick={() => void parse()}>{busy ? <ThinkingDots /> : <ArrowDown size={18}/>}{busy ? t("正在解析") : t("解析链接")}</button>
        <button className={intent === 'transcript' ? 'primary-button' : 'secondary-button extract-link-button'} disabled={busy || transcribing} onClick={() => void extractText()}>{transcribing ? <ThinkingDots /> : <FileText size={16}/>} {transcribing ? t("正在提取文案…") : t("提取文案")}</button><div className="download-language"><Select aria-label={t("文案语言")} value={textLanguage} disabled={busy || transcribing} onChange={e => setTextLanguage(e.target.value)}><option value="auto">{t("自动识别")}</option><option value="chinese">{t("中文")}</option><option value="english">{t("英文")}</option></Select></div>
        {platform && <span className="detected-platform">{t(platform.name)}</span>}
      </div>
      <p className="download-platforms"><span>{t("主要平台")}</span><span>{t("抖音 · 小红书 · B站 · 快手 · YouTube · TikTok · X · Instagram")}</span></p>
      {busy && <ProcessingStatus kind="parse" status={t("正在解析链接")}/>}
      {!busy && parseMs !== null && <p className="parse-timing" role="status"><Clock3 size={13}/>{busy ? t("解析中") : error ? t("本次解析用时") : t("解析完成")} · {formatElapsed(busy ? Math.max(0, clock - parseStarted) : parseMs ?? 0)}</p>}
      {error && <DownloadFailure error={error} source={safeShare(input)}/>}
      {data && (transcript || transcribing || transcriptError) && <div className="download-result-tabs" role="group" aria-label={t("解析结果类型")}><button aria-pressed={resultView === 'media'} onClick={() => setResultView('media')}>{t("下载结果")}</button><button aria-pressed={resultView === 'transcript'} onClick={() => setResultView('transcript')}>{t("视频文案")}</button></div>}</div><div className="download-content-panes">{resultView === 'transcript' && <LinkTranscript draftText={draftText} draftRows={draftRows} title={transcriptTitle || t('视频文案')} recordId={transcriptRecord} onChange={value=>{setTranscript(value);persistWorkspace({result:value,partial:false});}} result={transcript} busy={transcribing} progress={transcriptProgress} status={transcriptStatus} error={transcriptError} onStop={() => transcriptAbort.current?.abort()}/>}{isTauri() && !data && !jobs.length && resultView === 'media' && <div className="download-desktop-empty"><ArrowDown size={30}/></div>}{data && resultView === 'media' && <div className="download-result reveal" data-testid="download-result">
        <div className="result-heading"><span className="eyebrow">{t(data.platformName)} / {data.type === 'image' ? 'IMAGE' : 'MEDIA'}</span><h3 title={data.title}>{data.title || t("你的文件已就绪")}</h3>{data.author && <p>{data.author}</p>}</div>
        {data.type === 'image' ? <div className="image-results">{data.images?.map((image, index) => <button key={`${index}-${image.url}`} onClick={() => save(image.url, 'jpg', index)} disabled={jobs.some(job => job.input.sourceUrl === sourceUrl && job.input.index === index && ['queued', 'downloading'].includes(job.status))}><img alt={t("图片 {0}", [index + 1])} src={`/api/proxy?url=${encodeURIComponent(image.url)}`} loading="lazy"/><span><ArrowDown size={15}/>{t("保存")}{index + 1}</span></button>)}</div> : <>
          <div className="download-control-group"><div className="download-output" role="group" aria-label={t("下载内容")}><button aria-pressed={outputFormat === 'original'} onClick={() => setOutputFormat('original')}>{data.type === 'audio' ? t("原音频") : t("视频")}</button><button aria-pressed={outputFormat === 'mp3'} onClick={() => setOutputFormat('mp3')}>{t("MP3 音频")}{downloadFormatSize({ filesizeApprox: estimateMp3Bytes(mediaDuration?.url === current?.url ? mediaDuration?.seconds : undefined) }) && <span> · {downloadFormatSize({ filesizeApprox: estimateMp3Bytes(mediaDuration?.url === current?.url ? mediaDuration?.seconds : undefined) })}</span>}</button><small>{outputFormat === 'mp3' ? t("提取音频并生成 MP3 · 本机处理") : t("保留原作品格式")}</small></div>
          {outputFormat !== 'mp3' && !isTauri() && (formats.length > 1 || formats.some(f => downloadFormatSize(f))) && <div className="format-choices">{formats.map((f, index) => <button key={f.id} className={index === selected ? 'selected' : ''} onClick={() => setSelected(index)}>{uiLabel(f.label)}{downloadFormatSize(f) && <span className="format-file-size"> · {downloadFormatSize(f)}</span>}</button>)}</div>}
          <div className="result-actions">
          <button className="quiet-button" disabled={transcribing} onClick={() => void extractText(sourceUrl)}><FileText size={16}/>{t("提取文案")}</button>
          {!preparedJob && <button className="primary-button" disabled={Boolean(currentJob)} onClick={() => save(current?.url, current?.ext)}><ArrowDown size={18}/>{currentJob ? currentJob.status === 'queued' ? t("已加入下载队列") : currentJob.transfer?.stage==='processing'?t('正在整理文件…'):`${mobileVideo ? t("准备中") : t("下载中")}${currentJob.progress !== null ? ` ${currentJob.progress}%` : ''}` : mobileVideo ? t("准备视频并保存") : outputFormat === 'mp3' ? t("保存 MP3 音频") : isTauri() ? data.type === 'audio' ? t("保存音频") : t("保存视频") : t("保存 {0}", [current?.label || t("文件")])}</button>}
          </div>
          </div>
          {data.type==='video'&&<CreationEntry source={{url:sourceUrl,mediaUrl:formats.find(f=>!f.audioOnly)?.url,formatId:formats.find(f=>!f.audioOnly)?.id,ext:formats.find(f=>!f.audioOnly)?.ext,title:data.title||'video'}}/>}
          {preparedJob?.output && <MobileVideoSave key={preparedJob.output} url={preparedJob.output}/>}
          {!isTauri() && current && <div className="result-media" id="download-preview">{current.audioOnly || data.type === 'audio' ? <audio controls onLoadedMetadata={e => setMediaDuration({url: current.url, seconds: e.currentTarget.duration})} src={`/api/proxy?url=${encodeURIComponent(current.url)}`}/> : <video key={current.id} onLoadedMetadata={e => setMediaDuration({url: current.url, seconds: e.currentTarget.duration})} controls playsInline preload="metadata" src={`/api/proxy?url=${encodeURIComponent(current.url)}`}/>}</div>}
        </>}
      </div>}
      {jobs.length > 0 && <section className="download-jobs" aria-label={t("下载任务")}>
        <div className="download-jobs-heading"><h3>{t("下载任务")}<span>{running}{t("个下载中")}{waiting > 0 ? t(" · {0} 个等待中", [waiting]) : ''}</span></h3>{jobs.some(job => !['queued', 'downloading'].includes(job.status)) && <button className="quiet-button" onClick={() => { if (retainedDownload) {
            URL.revokeObjectURL(retainedDownload);
            retainedDownload = '';
        } clearPreparedVideos(); queue.clearFinished(); }}>{t("清理已结束")}</button>}</div>
        <p className="download-jobs-hint">{t("同时下载")}{DOWNLOAD_CONCURRENCY}{t("个，其余排队")}</p>
        <ol className="download-job-list">{[...jobs].reverse().map(job => <li className="download-job" key={job.id} data-job-id={job.id} data-status={job.status}>
          <div className="download-job-top"><div className="download-job-name"><strong title={job.input.title}>{job.input.title}{job.input.index === undefined ? '' : t(" · 图片 {0}", [job.input.index + 1])}</strong><small>{job.input.ext.toUpperCase()} · {job.status === 'queued' ? t("等待下载") : job.status === 'downloading' ? job.transfer?.stage==='processing'?t('正在整理文件…'):job.input.outputFormat === 'mp3' && (job.progress ?? 0) >= 85 && !job.input.native ? t("生成 MP3 {0}%", [job.progress]) : t("下载中{0}", [job.progress === null ? '' : ` ${job.progress}%`]) : job.status === 'done' ? getPreparedVideo(job.output) ? t("视频已准备好，待保存到手机") : job.input.native ? t("文件已保存") : isMobileBrowser() && job.output?.startsWith('blob:') && job.output !== retainedDownload ? t("视频已释放，可重新准备") : t("文件已交给下载") : job.status === 'cancelled' ? t("已取消") : t("下载失败")}</small></div><div className="download-job-actions">
            {job.status === 'done' && <Check size={17} aria-label={t("文件准备完成")}/>}
            {(job.status === 'downloading' || job.status === 'queued') && <button className="quiet-button" onClick={() => queue.cancel(job.id)} aria-label={t("取消 {0}", [job.input.title])}><X size={15}/>{t("取消")}</button>}
            {(job.status==='cancelled'||job.status==='error'&&!['none','reparse'].includes(downloadProblem(job.error).action)) && <button className="quiet-button" onClick={() => queue.retry(job.id)} aria-label={t("重试 {0}", [job.input.title])}><RotateCcw size={15}/>{t("重试")}</button>}
            {job.status === 'done' && !job.input.native && isMobileBrowser() && job.output?.startsWith('blob:') && !getPreparedVideo(job.output) && job.output !== retainedDownload && <button className="secondary-button" onClick={() => queue.enqueue(job.input)}>{t("重新准备")}</button>}
            {job.status === 'done' && job.input.native && <button className="quiet-button" onClick={() => void invoke('reveal_in_finder', { path: job.output }).catch(() => setError(t("无法打开文件目录")))}><FolderOpen size={16}/>{t("打开目录")}</button>}
          </div></div>
          <p className="job-timing"><Clock3 size={12}/>{job.status === 'queued' ? t("排队 {0}", [formatElapsed(Math.max(0, clock - job.enqueuedAt))]) : <><span>{t("解析")}{formatElapsed(job.input.parseMs ?? 0)}</span><span>{t("下载")}{formatElapsed(job.timing?.downloadMs ?? Math.max(0, clock - (job.startedAt ?? clock)))}</span>{job.timing && <span>{t("合计")}{formatElapsed(job.timing.totalMs ?? 0)}</span>}{(job.timing?.queueMs ?? 0) >= 1000 && <span>{t("含排队")}{formatElapsed(job.timing!.queueMs!)}</span>}</>}</p>
          {job.status === 'downloading' && <TransferStatus stats={job.transfer} started={job.startedAt??clock} now={clock}/>}
          {job.status === 'downloading' && <div className={`job-progress ${job.progress === null ? 'indeterminate' : ''}`} role="progressbar" aria-label={t("{0} 下载进度", [job.input.title])} aria-valuemin={0} aria-valuemax={100} aria-valuenow={job.progress ?? undefined}><span style={{ width: job.progress === null ? '35%' : `${job.progress}%` }}/></div>}
          {job.status === 'done' && getPreparedVideo(job.output) && job.output && job.id !== preparedJob?.id && <MobileVideoSave key={job.output} url={job.output}/>}
          {job.status === 'done' && job.input.type === 'video' && job.input.ext !== 'mp3' && job.output && (job.input.native || job.output === retainedDownload || getPreparedVideo(job.output)) && <ContinueActions path={job.input.native ? job.output : undefined} url={!job.input.native ? job.output : undefined} name={getPreparedVideo(job.output)?.file.name ?? job.input.title + '.' + job.input.ext}/>}
          {job.status === 'error' && <DownloadFailure error={job.error} source={job.input.sourceUrl} onReparse={() => {replaceInput(job.input.sourceUrl);void parse(job.input.sourceUrl);}}/>}
        </li>)}</ol>
      </section>}
      </div><div className="history-strip download-library"><button className="quiet-button" onClick={() => setShowHistory(true)} aria-haspopup="dialog"><History size={16}/>{t("最近下载")}<span>{history.length}</span></button><button className="quiet-button" title={t("本地视频提取／最近文案")} aria-label={t("本地视频提取／最近文案")} onClick={() => openTool('transcribe')}><FileText size={16}/>{t("视频文案")}<ArrowUpRight size={13}/></button></div>
      {showHistory && <WorkbenchPanel title={t("最近下载")} onClose={() => setShowHistory(false)}>{historyContent}</WorkbenchPanel>}
    </div>);
}

function DownloadFailure({error,source,onReparse}:{error:unknown;source?:string;onReparse?:()=>void}){
 const problem=downloadProblem(error)
 const [copied,setCopied]=useState(false),[copyFailed,setCopyFailed]=useState(false)
 const raw=String(error instanceof Error?error.message:error??'')
 useEffect(()=>{setCopied(false);setCopyFailed(false)},[raw])
 return <div className="download-failure"><p className="tool-error" role="alert">{t(problem.message)}</p>{problem.action==='reparse'&&onReparse&&<button className="secondary-button compact-button" onClick={onReparse}>{t('重新解析此链接')}</button>}{problem.action==='open-source'&&source&&/^https?:\/\//.test(source)&&<a className="secondary-button compact-button" href={source} target="_blank" rel="noopener noreferrer">{t('打开原网页')}</a>}{isTauri()?<details><summary>{t('查看错误详情')}</summary><pre>{raw}</pre></details>:<button className="secondary-button compact-button" onClick={async()=>{try{await navigator.clipboard.writeText(raw);setCopied(true);setCopyFailed(false)}catch{setCopyFailed(true)}}}>{copied?t("已复制"):copyFailed?t("复制失败，请重试"):t("复制错误详情")}</button>}</div>
}

function safeShare(value:string){try{return shareUrl(value)}catch{return undefined}}
