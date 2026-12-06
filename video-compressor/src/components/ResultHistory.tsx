import {uiError} from '../i18n/core'
import {t} from '../i18n/core'
import { useEffect, useState } from 'react';
import { confirm } from '@tauri-apps/plugin-dialog';
import { useDesktopBusy } from '../lib/desktop-tasks';
import { invoke } from '@tauri-apps/api/core';
import { FolderOpen, Play, Download, History } from 'lucide-react';
import { isTauri } from '../lib/env';
import { browserResults, browserResultAction, type ResultRecord } from '../lib/result-history';
import { DesktopRepair } from '../lib/desktop-repair';
const labels: Record<string, string> = { enhance: '高清增强', ai: 'AI 修复', quick: '快速修补', 'subtitle-track': '移除字幕轨', translate: '英文字幕与配音', 'translate-subtitles': '英文字幕 · 保留原声音', 'translate-dub': '英文配音' };
export default function ResultHistory({ version }: {
    version: number;
}) {
    const processing = useDesktopBusy();
    const native = isTauri(), [items, setItems] = useState<ResultRecord[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState('');
    useEffect(() => { let active = true; void (native ? invoke<ResultRecord[]>('library_list') : browserResults()).then(result => { if (active)
        setItems(result); }).catch(() => { if (active)
        setError('暂时无法读取处理历史'); }); return () => { active = false; }; }, [native, version]);
    async function action(item: ResultRecord, kind: 'open' | 'reveal' | 'save') {
        setBusy(item.id);
        setError('');
        try {
            if (native) {
                if (kind === 'save')
                    await new DesktopRepair().save(item.id, item.title.replace(/\.[^.]+$/, '') + (item.kind.startsWith('translate') ? '_english' : '_repaired') + '.mp4');
                else
                    await invoke('library_action', { id: item.id, action: kind });
            }
            else if (kind !== 'reveal')
                await browserResultAction(item, kind);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
        finally {
            setBusy('');
        }
    }
    return <section className="result-history" aria-label={t("处理历史")}><div className="section-label"><span><History size={16}/>{t("处理历史")}</span><small>{native ? t("自动保存在本机，重启后仍可打开") : t("浏览器保留最近 10 条，最多 200 MB")}</small></div><p className="history-explanation">{native ? t("处理完成即生成独立文件，无需先另存。打开视频或在文件夹中查看，也可另存到其他位置。") : t("结果保存在当前浏览器。下载后的文件夹可从浏览器下载列表打开。")}</p>{error && <p className="tool-error" role="alert">{uiError(error)}</p>}<ol>{items.map(item => <li key={item.id}><div className="result-record-copy"><strong title={item.title}>{item.title}</strong><small>{item.kind.endsWith('+hd') ? t("{0} · 高清增强", [t(labels[item.kind.slice(0, -3)] || '处理视频')]) : t(item.kind==='clip'?'智能切片':labels[item.kind] || '处理视频')} · {new Date(item.created_at * 1000).toLocaleString('zh-CN')} · {item.bytes < 1024 * 1024 ? `${Math.ceil(item.bytes / 1024)} KB` : `${(item.bytes / 1024 / 1024).toFixed(1)} MB`}{!item.exists ? t(" · 文件已移动或删除") : ''}</small></div><div className="result-record-actions">{native && <button className="quiet-button" disabled={processing || !!busy} onClick={async () => { if (!await confirm(t("删除软件内部的处理结果及其记录？原视频和已另存的副本会保留。"), { title: t("删除内部副本"), kind: 'warning' }))
        return; setBusy(item.id); try {
        await invoke('library_remove', { id: item.id });
        setItems(rows => rows.filter(r => r.id !== item.id));
        window.dispatchEvent(new Event('lightvid:storage-change'));
    }
    catch (e) {
        setError(String(e));
    }
    finally {
        setBusy('');
    } }}>{t("删除内部副本")}</button>}<button className="quiet-button" disabled={!item.exists || !!busy} onClick={() => void action(item, 'open')}><Play size={14}/>{t("打开视频")}</button>{native && <button className="quiet-button" disabled={!item.exists || !!busy} onClick={() => void action(item, 'reveal')}><FolderOpen size={14}/>{t("所在文件夹")}</button>}<button className="quiet-button" disabled={!item.exists || !!busy} onClick={() => void action(item, 'save')}><Download size={14}/>{native ? t("另存为") : t("下载")}</button></div></li>)}</ol>{!items.length && <p className="history-empty">{t("还没有处理记录，完成后会自动出现在这里。")}</p>}</section>;
}
