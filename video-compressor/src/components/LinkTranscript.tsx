import {uiError} from '../i18n/core'
import {t,uiMessage} from '../i18n/core'
import ProcessingStatus, { TextSkeleton } from './ProcessingStatus';
import { FileText, X } from 'lucide-react';
import type { TranscriptResult } from '../lib/transcript';
import TranscriptEditor from './TranscriptEditor';
import TaskTiming from './TaskTiming';
export default function LinkTranscript({ title, result, busy, progress, status, error, onStop, onChange, recordId, draftText = '', draftRows = [] }: {
    draftRows?: TranscriptResult['rows'];
    draftText?: string;
    title: string;
    result: TranscriptResult | null;
    busy: boolean;
    progress: number;
    status: string;
    error: string;
    onStop: () => void;
    onChange: (result: TranscriptResult) => void;
    recordId?: number | false;
}) { return <section className={`link-transcript${busy && (draftRows.length || draftText) ? ' has-draft' : ''}`} aria-label={t("链接文案结果")}><div className="link-transcript-heading"><h3><FileText size={16}/>{t("视频文案")}</h3>{busy && <button className="quiet-button" onClick={onStop}><X size={14}/>{t("停止")}</button>}</div><strong title={title}>{title}</strong>{status && !busy && <p role="status">{uiMessage(status)}</p>}{busy && <><ProcessingStatus status={status} progress={progress}/><TaskTiming busy={busy} progress={0} stage={uiMessage(status)}/></>}{result || draftRows.length || draftText ? <TranscriptEditor result={result || { rows: draftRows, text: draftText || draftRows.map(row => row.text).join('\n'), srt: '' }} animate streaming={busy} title={title} onChange={onChange} recordId={recordId}/> : busy ? <TextSkeleton /> : <textarea aria-label={t("文案提取状态")} disabled value="" placeholder={busy ? t("正在识别视频中的语音…") : t("提取的文案将显示在这里")}/>} {error && <p role="alert" className="tool-error">{uiError(error)}</p>}</section>; }
