import {t,localizedPath} from '../i18n/core'
import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { save } from '@tauri-apps/plugin-dialog';
import { isTauri } from '../lib/env';
import { useDesktopTask } from '../lib/desktop-tasks';
export default function FileResultActions({ output, name, tool }: {
    output: string;
    name: string;
    tool: string;
}) { const [busy, setBusy] = useState(false), [message, setMessage] = useState(''); useDesktopTask(busy, tool, '正在另存文件'); async function action(kind: 'open' | 'reveal' | 'save') { setBusy(true); setMessage(''); try {
    if (kind === 'open')
        await invoke('media_open', { path: output });
    else if (kind === 'reveal')
        await invoke('reveal_in_finder', { path: output });
    else {
        const outputName = output.split('/').pop() || name, ext = outputName.split('.').pop() || 'mp4', destination = await save({ defaultPath: outputName, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
        if (destination) {
            await invoke('media_save_copy', { source: output, destination });
            setMessage('已另存到所选位置');
        }
    }
}
catch (e) {
    setMessage(String(e));
}
finally {
    setBusy(false);
} } return <div className="file-result-actions">{isTauri() ? <><small>{t("已保存在源文件夹")}</small><div><button className="quiet-button" disabled={busy} onClick={() => void action('open')}>{t("打开文件")}</button><button className="quiet-button" disabled={busy} onClick={() => void action('reveal')}>{t("所在文件夹")}</button><button className="quiet-button" disabled={busy} onClick={() => void action('save')}>{t("另存为")}</button></div></> : <div><a className="quiet-button" href={localizedPath(output)} target="_blank" rel="noopener noreferrer">{t("预览文件")}</a><a className="quiet-button" href={localizedPath(output)} download={name}>{t("保存文件")}</a></div>}{message && <small role="status">{message}</small>}</div>; }
