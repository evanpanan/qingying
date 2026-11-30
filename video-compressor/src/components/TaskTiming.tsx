import {t} from '../i18n/core'
import { useEffect, useState } from 'react';
function durationLabel(seconds: number) { return seconds < 60 ? t('{0} 秒',[Math.max(1,Math.round(seconds))]) : t('{0} 分 {1} 秒',[Math.floor(seconds/60),Math.round(seconds%60)]); }
export default function TaskTiming({ busy, progress, stage }: {
    busy: boolean;
    progress: number;
    stage?: string;
}) { const [started, setStarted] = useState(0), [now, setNow] = useState(0); useEffect(() => { if (!busy)
    return; const t = Date.now(); const kickoff = setTimeout(() => { setStarted(t); setNow(t); }, 0); const timer = setInterval(() => setNow(Date.now()), 1000); return () => { clearTimeout(kickoff); clearInterval(timer); }; }, [busy]); if (!busy || !started)
    return null; const elapsed = Math.max(0, (now - started) / 1000), remaining = !/模型|准备|下载|model|prepar|download/i.test(stage || '') && elapsed > 5 && progress >= 10 && progress < 96 ? elapsed * (100 - progress) / progress : 0; return <small className="task-timing" role="status">{t("已用")}{durationLabel(elapsed)}{remaining > 0 ? t(" · 预计还需约 {0}", [durationLabel(remaining)]) : t(" · 正在处理")}{remaining > 0 && t("（随处理速度调整）")}</small>; }
