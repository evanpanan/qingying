import {t} from '../i18n/core'
import { useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { getPreparedVideo, canShareVideo, sharePreparedVideo, downloadPreparedVideo } from '../lib/mobile-save';
export default function MobileVideoSave({ url }: {
    url: string;
}) {
    const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
    const value = getPreparedVideo(url);
    if (!value)
        return <p className="mobile-save-hint" role="status">{t("视频已释放，需要保存时请重新准备。")}</p>;
    const shareable = canShareVideo(value);
    async function share() { setBusy(true); setMessage(''); try {
        await sharePreparedVideo(url);
        setMessage('已交给系统，请确认保存位置。');
    }
    catch (error) {
        if (!(error && typeof error==='object' && 'name' in error && error.name === 'AbortError'))
            setMessage('未能打开分享面板，可以下载文件后在系统中保存。');
    }
    finally {
        setBusy(false);
    } }
    return <div className="mobile-video-save"><div className="mobile-video-save-actions">{shareable && <button className="primary-button" disabled={busy} onClick={() => void share()}><Share2 size={16}/>{busy ? t("正在打开…") : t("保存到手机")}</button>}<button disabled={busy} className={shareable ? 'secondary-button' : 'primary-button'} onClick={() => { try{downloadPreparedVideo(url); setMessage('已交给浏览器下载，请在下载记录或“文件”中查看。')}catch{setMessage('视频已释放，需要保存时请重新准备。')} }}><Download size={15}/>{t("下载文件")}</button></div><p className="mobile-save-hint">{shareable ? t("在系统分享面板中选择“存储视频”。是否支持存入相册由手机决定。") : t("此浏览器不能直接分享视频。下载后可在“文件”中打开，再通过系统分享存入相册。")}</p>{message && <p className="mobile-save-hint" role="status">{t(message)}</p>}</div>;
}
