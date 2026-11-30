import {uiError} from '../i18n/core'
import {t,uiLabel} from '../i18n/core'
import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Trash2, Check } from 'lucide-react';
import { errorMessage } from '../lib/error-message';
interface Package {
    name: string;
    path: string;
    size: number;
}
export default function InstallerCleanup() { const [items, setItems] = useState<Package[] | null>(null), [selected, setSelected] = useState<string[]>([]), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState(''); async function scan() { setBusy(true); setError(''); try {
    const rows = await invoke<Package[]>('installer_packages');
    setItems(rows);
    setSelected(rows.map(x => x.path));
}
catch (e) {
    setError(errorMessage(e));
}
finally {
    setBusy(false);
} } async function remove() { setBusy(true); setError(''); try {
    const value = await invoke<{
        removed: number;
        errors: string[];
    }>('installer_trash', { paths: selected });
    setMessage(`已将 ${value.removed} 个安装包移到废纸篓`);
    setError(value.errors.join('\n'));
    const rows = await invoke<Package[]>('installer_packages');
    setItems(rows);
    setSelected(rows.map(x => x.path));
}
catch (e) {
    setError(errorMessage(e));
}
finally {
    setBusy(false);
} } return <div className="installer-cleanup">{items === null ? <button className="quiet-button" disabled={busy} onClick={() => void scan()}><Trash2 size={15}/>{busy ? t("正在查找…") : t("查看并清理安装包")}</button> : <><p>{t("仅列出“下载”文件夹中的轻影安装包。")}</p>{items.length ? <><ul>{items.map(item => <li key={item.path}><label><input type="checkbox" checked={selected.includes(item.path)} disabled={busy} onChange={e => setSelected(e.target.checked ? [...selected, item.path] : selected.filter(x => x !== item.path))}/><span>{uiLabel(item.name)}<small>{(item.size / 1024 / 1024).toFixed(1)} MB</small></span></label></li>)}</ul><button className="quiet-button" disabled={busy || !selected.length} onClick={() => void remove()}><Trash2 size={15}/>{busy ? t("正在清理…") : t("移到废纸篓（{0}）", [selected.length])}</button></> : <p>{t("没有需要清理的安装包。")}</p>}</>}{message && <p role="status"><Check size={14}/>{message}</p>}{error && <p className="tool-error" role="alert">{uiError(error)}</p>}</div>; }
