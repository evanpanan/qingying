import {uiError} from '../i18n/core'
import {t} from '../i18n/core'
import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { confirm } from '@tauri-apps/plugin-dialog';
import { HardDrive, AudioLines, Clock, Film, Trash2 } from 'lucide-react';
import { useDesktopBusy } from '../lib/desktop-tasks';
import { formatBytes } from '../lib/compress';
import WorkbenchPanel from './WorkbenchPanel';
import ResultHistory from './ResultHistory';
import './desktop-settings.css';
export default function StorageManager({ hideEntry = false }: {
    hideEntry?: boolean;
}) { const [open, setOpen] = useState(false), [usage, setUsage] = useState<{
    models: number;
    temporary: number;
    results: number;
} | null>(null), [error, setError] = useState(''), [working, setWorking] = useState(false), [version, setVersion] = useState(0), [tab, setTab] = useState<'overview' | 'results'>('overview'), busy = useDesktopBusy(); useEffect(() => { const changed = () => setVersion(v => v + 1), show = () => setOpen(true); window.addEventListener('lightvid:storage-change', changed); window.addEventListener('lightvid:storage-open', show); return () => { window.removeEventListener('lightvid:storage-change', changed); window.removeEventListener('lightvid:storage-open', show); }; }, []); useEffect(() => { if (open)
    void invoke<typeof usage>('storage_usage').then(setUsage).catch(e => setError(String(e))); }, [open, version]); const total = usage ? usage.models + usage.temporary + usage.results : 0; async function clear() { if (!await confirm(t('清除后，下一次语音任务会重新下载模型。原视频和处理结果会保留。'), { title: t('清除语音模型缓存'), kind: 'warning' }))
    return; setWorking(true); setError(''); try {
    await invoke('storage_clear_models');
    setVersion(v => v + 1);
}
catch (e) {
    setError(String(e));
}
finally {
    setWorking(false);
} } return <>{!hideEntry && <button className="quiet-button storage-entry" onClick={() => setOpen(true)}>{t("存储管理")}</button>}{open && <WorkbenchPanel title={t("存储管理")} className="storage-panel" onClose={() => setOpen(false)}><div className="storage-tabs" role="group" aria-label={t("存储视图")}><button aria-pressed={tab === 'overview'} onClick={() => setTab('overview')}>{t("空间概览")}</button><button aria-pressed={tab === 'results'} onClick={() => setTab('results')}>{t("处理结果")}</button></div>{tab === 'overview' ? usage ? <><div className="storage-total"><span><HardDrive size={17}/>{t("轻影文件")}</span><strong>{formatBytes(total)}</strong><div className="storage-meter" aria-hidden="true">{[usage.models, usage.temporary, usage.results].map((size, i) => <i key={i} style={{ width: total ? `${size / total * 100}%` : '0%' }}/>)}</div></div><div className="storage-categories"><article><AudioLines size={18}/><div><strong>{t("语音模型")}</strong><small>{t("用于本机识别，可再次下载")}</small></div><b>{formatBytes(usage.models)}</b><button className="storage-clear" disabled={busy || working || !usage.models} onClick={() => void clear()}><Trash2 size={13}/>{working ? t("清理中") : t("清理")}</button></article><article><Clock size={18}/><div><strong>{t("临时文件")}</strong><small>{t("随任务释放或下次启动清理")}</small></div><b>{formatBytes(usage.temporary)}</b></article><article><Film size={18}/><div><strong>{t("处理结果")}</strong><small>{t("软件自动保留的内部副本")}</small></div><b>{formatBytes(usage.results)}</b><button className="quiet-button" onClick={() => setTab('results')}>{t("管理")}</button></article></div><p className="storage-footnote">{t("原视频和已另存的文件独立保留。")}</p></> : <p role="status">{t("正在读取存储信息…")}</p> : <ResultHistory version={version}/>} {error && <p role="alert" className="tool-error">{uiError(error)}</p>}</WorkbenchPanel>}</>; }
