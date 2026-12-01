import './usage-preference.css'
import {t} from '../i18n/core'
import * as React from 'react';
import { useSyncExternalStore } from 'react';
import { usageEnabled, setUsageEnabled } from '../lib/product-analytics';
export default function UsagePreference() { const enabled = useSyncExternalStore(notify => { window.addEventListener('lightvid:usage-preference', notify); window.addEventListener('storage', notify); return () => { window.removeEventListener('lightvid:usage-preference', notify); window.removeEventListener('storage', notify); }; }, usageEnabled, () => true); return <React.Fragment><label className="usage-preference"><span><strong>{t("匿名使用统计")}</strong><small>{t("仅功能、结果和耗时，不含视频和文案。")}</small></span><input type="checkbox" role="switch" checked={enabled} onChange={e => setUsageEnabled(e.target.checked)}/></label></React.Fragment>; }
