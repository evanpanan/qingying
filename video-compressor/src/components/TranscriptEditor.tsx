import {uiError} from '../i18n/core'
import {t} from '../i18n/core'
import TranscriptText from './TranscriptText';
import './transcript-editor.css';
import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Copy, Download, Check } from 'lucide-react';
import { isTauri } from '../lib/env';
import { subtitles } from '../../desktop-ai/translation-core.mjs';
import { updateTranscript } from '../lib/transcript-history';
import type { TranscriptResult } from '../lib/transcript';
export default function TranscriptEditor({ result, title, recordId, onChange, onSeek, streaming = false, animate = false }: {
    streaming?: boolean;
    animate?: boolean;
    result: TranscriptResult;
    title: string;
    recordId?: number | false;
    onChange: (value: TranscriptResult) => void;
    onSeek?: (time: number) => void;
}) {
    const timed = result.timing !== 'none' && result.rows.length > 0;
    const [motion, setMotion] = useState(true);
    const [view, setView] = useState<'full' | 'rows'>('full'), [copied, setCopied] = useState(false), [error, setError] = useState('');
    function change(index: number, text: string) { const rows = result.rows.map((row, i) => i === index ? { ...row, text } : row), value = { rows, text: rows.map(row => row.text).join('\n'), srt: subtitles(rows) }; onChange(value); updateTranscript(recordId, value); }
    async function exportFile(ext: 'txt' | 'srt') { try {
        if(ext==='srt' && !result.srt)return;
        const text = ext === 'txt' ? result.text : result.srt, name = title.replace(/[\\/:*?"<>|\n\r]/g, '_').replace(/\.[^.]+$/, '').slice(0, 80) + '.' + ext;
        if (isTauri()) {
            const destination = await save({ defaultPath: name, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
            if (destination)
                await invoke('transcript_save', { destination, text });
        }
        else {
            const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })), a = document.createElement('a');
            a.href = url;
            a.download = name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    }
    catch (e) {
        setError(String(e));
    } }
    return <div className="transcript-editor">{!streaming && timed && <div className="transcript-view-tabs" role="group" aria-label={t("文案显示方式")}><button aria-pressed={view === 'full'} onClick={() => { setMotion(false); setView('full'); }}>{t("全文预览")}</button><button aria-pressed={view === 'rows'} onClick={() => { setMotion(false); setView('rows'); }}>{t("逐句校对")}</button></div>}{!timed && !streaming ? <textarea aria-label={t('视频文案')} value={result.text} onChange={event => { const value:TranscriptResult={rows:[],text:event.target.value,srt:'',timing:'none'};onChange(value);updateTranscript(recordId,value); }}/> : streaming || !timed || view === 'full' ? <TranscriptText text={result.text} animate={animate && motion} streaming={streaming}/> : <ol className="transcript-edit-rows">{result.rows.map((row, i) => <li key={i}><button disabled={!onSeek} className="quiet-button" onClick={() => onSeek?.(row.start)}>{Math.floor(row.start / 60)}:{String(Math.floor(row.start % 60)).padStart(2, '0')}</button><textarea aria-label={t("第 {0} 句文案", [i + 1])} value={row.text} onChange={e => change(i, e.target.value)}/></li>)}</ol>}{!streaming && <>{timed && <small>{t("逐句校对后，复制、TXT、SRT 与最近文案同步更新。")}</small>}<div className="transcript-exports"><button className="quiet-button" onClick={async () => { try {
        if (isTauri())
            await writeText(result.text);
        else
            await navigator.clipboard.writeText(result.text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }
    catch (e) {
        setError(String(e));
    } }}>{copied ? <Check size={15}/> : <Copy size={15}/>}{t("复制文案")}</button><button className="quiet-button" onClick={() => void exportFile('txt')}><Download size={15}/>TXT</button>{result.srt && <button className="quiet-button" onClick={() => void exportFile('srt')}><Download size={15}/>{t("SRT 字幕")}</button>}</div></>}{error && <p role="alert">{uiError(error)}</p>}</div>;
}
