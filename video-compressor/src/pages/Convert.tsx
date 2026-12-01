import {uiError} from '../i18n/core'
import {converterEntryFormat} from '../lib/converter-entry'
import {t,uiLabel} from '../i18n/core'
import FileResultActions from '../components/FileResultActions';
import ContinueActions from '../components/ContinueActions';
import TaskTiming from '../components/TaskTiming';
import { useToolSource } from '../lib/tool-source';
import { useDesktopBusy, useDesktopTask } from '../lib/desktop-tasks';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Plus, FileVideo, Check, X, ShieldCheck } from 'lucide-react';
import { pickVideoFiles, formatBytes, type CompressInput } from '../lib/compress';
import { convertVideo } from '../lib/convert';
import { FORMATS, type OutputFormat } from '../lib/media';
import { isTauri } from '../lib/env';
import { useDesktopVideoDrop } from '../lib/desktop';
interface Job {
    id: string;
    input: CompressInput;
    state: 'ready' | 'working' | 'done' | 'error';
    progress: number;
    output?: string;
    name?: string;
    size?: number;
    error?: string;
}
export default function Converter({ active = true, hideIntro = false }: {
    active?: boolean;
    hideIntro?: boolean;
}) {
    const [format, setFormat] = useState<OutputFormat>('mp4');
    const [jobs, setJobs] = useState<Job[]>([]);
    const [busy, setBusy] = useState(false);
    useDesktopTask(busy, 'convert', '格式转换', jobs.find(j => j.state === 'working')?.progress);
    const [error, setError] = useState('');
    const systemBusy = useDesktopBusy();
    const busyRef = useRef(false), abort = useRef<AbortController | null>(null);
    const urls = useRef<string[]>([]);
    useEffect(() => { if (!isTauri() && !busyRef.current) setFormat(converterEntryFormat(window.location.search)); }, []);
    useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);
    function add(inputs: CompressInput[]) {
        setJobs((old) => [...old, ...inputs.map((input) => ({ id: crypto.randomUUID(), input, state: 'ready' as const, progress: 0 }))]);
    }
    useDesktopVideoDrop(active && !busy, add, { tool: 'convert' });
    useToolSource('convert', active && !busy, source => add([source]));
    useEffect(() => () => abort.current?.abort(), []);
    async function pick() {
        try {
            const files = await pickVideoFiles();
            if (files)
                add(files);
        }
        catch (e) {
            setError((e as Error).message);
        }
    }
    async function start() {
        if (busyRef.current)
            return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        const controller = new AbortController();
        abort.current = controller;
        const update = (id: string, patch: Partial<Job>) => setJobs((old) => old.map((j) => j.id === id ? { ...j, ...patch } : j));
        try {
            for (const job of jobs.filter((j) => j.state === 'ready' || j.state === 'error')) {
                if (controller.signal.aborted)
                    break;
                update(job.id, { state: 'working', progress: 0, error: undefined });
                try {
                    const result = await convertVideo(job.input, format, (progress) => update(job.id, { progress }), controller.signal);
                    if (!isTauri())
                        urls.current.push(result.output);
                    update(job.id, { state: 'done', progress: 100, ...result });
                }
                catch (e) {
                    update(job.id, { state: 'error', error: controller.signal.aborted ? '已停止，可重新转换' : (e as Error).message });
                }
            }
        }
        finally {
            busyRef.current = false;
            setBusy(false);
        }
    }
    return <main className="workspace-page convert-page">
    {!hideIntro && <div className="page-intro reveal"><span className="eyebrow">03 / CONVERT</span><h1>{t("换个格式，")}<em>{t("继续创作。")}</em></h1><p>{t("视频格式转换，或只留下你喜欢的声音。")}</p></div>}
    <div className="conversion-layout">
      <section className="studio-panel">
        <div className="section-label"><span>{t("选择输出格式")}</span><ShieldCheck size={17}/></div>
        <div className="converter-formats">{FORMATS.map((f) => <button key={f.id} disabled={busy} className={format === f.id ? 'selected' : ''} onClick={() => setFormat(f.id)} aria-pressed={format === f.id}><span>{uiLabel(f.name)}</span><small>{uiLabel(f.description)}</small>{format === f.id && <Check size={16}/>}</button>)}</div>
        <div className={`drop-zone ${busy ? 'disabled' : ''}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy && !isTauri())
        add(Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi|m4v)$/i.test(f.name)).map((f) => ({ file: f, name: f.name, size: f.size }))); }}>
          <div className="format-orbit" aria-hidden="true"><FileVideo size={30}/><ArrowRight size={18}/><span>{format.toUpperCase()}</span></div>
          <h2>{t("把视频放进来")}</h2><p>{isTauri() ? t("支持拖入与批量选择 · 原目录保存，不覆盖源文件") : t("支持拖入与批量选择 · 500 MB 内 · 本地转换")}</p>
          <button className="primary-button" onClick={() => void pick()} disabled={busy}><Plus size={18}/>{t("选择视频")}</button>
        </div>
        {error && <p role="alert" className="tool-error">{uiError(error)}</p>}
        <div className="conversion-bottom">{busy && <><TaskTiming busy={busy} progress={jobs.find(j => j.state === 'working')?.progress || 0}/><button className="quiet-button" onClick={() => abort.current?.abort()}>{t("停止转换")}</button></>}<span>{jobs.length ? t("{0} 个文件", [jobs.length]) : (isTauri() ? '' : t("无需上传到服务器"))}</span><button className="primary-button" disabled={busy || !jobs.some((j) => j.state === 'ready' || j.state === 'error')} onClick={() => void start()}>{busy ? <span className="signal-bars"><i /><i /><i /></span> : <ArrowRight size={18}/>}{busy ? t("转换中") : t("转换为 {0}", [format.toUpperCase()])}</button></div>
      </section>
      <aside className="studio-panel job-panel"><div className="section-label"><span>{t("文件与记录")}</span><span>{jobs.filter((j) => j.state === 'done').length} / {jobs.length}</span></div>
        <div className="conversion-job-list">{!jobs.length && <div className="empty-jobs"><FileVideo size={36}/>{!isTauri() && <><p>{t("你的文件，会在这里变身。")}</p><span>{t("完成后可直接保存")}</span></>}</div>}
        {jobs.map((job) => <article className="media-job reveal" key={job.id}><div className="job-title"><FileVideo size={19}/><strong title={job.input.name}>{job.input.name}</strong><button className="icon-button" aria-label={t("移除 {0}", [job.input.name])} disabled={busy || systemBusy} onClick={() => { if (job.output?.startsWith('blob:'))
            URL.revokeObjectURL(job.output); setJobs((old) => old.filter((j) => j.id !== job.id)); }}><X size={16}/></button></div><small>{job.input.size ? formatBytes(job.input.size) : t("本地文件")}{job.size ? ` → ${formatBytes(job.size)}` : ''}</small>
          {job.state === 'working' && <><div className={`job-progress ${job.progress === 0 ? 'indeterminate' : ''}`} role="progressbar" aria-label={t("转换进度")} aria-valuenow={job.progress}><span style={{ width: job.progress ? `${job.progress}%` : '30%' }}/></div><small>{job.progress ? `${job.progress}%` : t("正在准备转换引擎")}</small></>}
          {job.state === 'error' && <p className="tool-error" role="alert">{uiError(job.error)}</p>}
          {job.state === 'done' && job.name?.endsWith('.mp4') && <ContinueActions path={job.output} url={job.output} name={job.name} exclude="convert"/>}
          {job.state === 'done' && <div className="job-complete"><span><Check size={16}/>{job.name?.split('.').pop()?.toUpperCase()}</span><FileResultActions output={job.output!} name={job.name || t("视频.mp4")} tool="convert"/></div>}
        </article>)}
        </div>
      </aside>
    </div>
  </main>;
}
