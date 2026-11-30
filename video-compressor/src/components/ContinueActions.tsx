import {uiError} from '../i18n/core'
import {t,uiLabel} from '../i18n/core'
import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { openTool, type SourceTool, type ToolSource } from '../lib/tool-source';
import { isTauri } from '../lib/env';
import type { ResultRecord } from '../lib/result-history';
export default function ContinueActions({ path, url, name, recordId, exclude }: {
    path?: string;
    url?: string;
    name: string;
    recordId?: string;
    exclude?: SourceTool;
}) { const [error, setError] = useState(''), [busy, setBusy] = useState(false); async function go(tool: SourceTool) { setBusy(true); setError(''); try {
    let source: ToolSource;
    if (isTauri()) {
        const file = path || (await invoke<ResultRecord[]>('library_list')).find(r => r.id === recordId)?.path;
        if (!file)
            throw Error('结果文件暂不可用，请从处理历史打开');
        source = { file, name, size: 0 };
    }
    else {
        if (!url)
            throw Error('请先保存文件，再导入相应工具');
        const blob = await (await fetch(url)).blob();
        source = { file: new File([blob], name, { type: blob.type || 'video/mp4' }), name, size: blob.size };
    }
    openTool(tool, source);
}
catch (e) {
    setError(String(e));
}
finally {
    setBusy(false);
} } return <div className="continue-actions"><span>{t("继续处理")}</span>{([['cleanup', t("修复／字幕")], ['transcribe', t("提取文案")], ['compress', t("压缩")], ['convert', t("转换")]] as const).filter(([tool]) => tool !== exclude).map(([tool, label]) => <button className="quiet-button" key={tool} disabled={busy} onClick={() => void go(tool)}>{uiLabel(label)}</button>)}{error && <small role="alert">{uiError(error)}</small>}</div>; }
