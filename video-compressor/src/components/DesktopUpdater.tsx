import TransferStatus from './TransferStatus'
import {byteLabel,sampleTransfer,transferStalled,type TransferStats} from '../lib/transfer-status'
import {cachedUpdate,wrapUpdate,stopUpdateDownload,type UpdateHandle} from '../lib/cached-update'
import {uiError} from '../i18n/core'
import {getLocale,t,uiLabel} from '../i18n/core'
import WorkbenchPanel from './WorkbenchPanel';
import './desktop-update.css';
import InstallerCleanup from './InstallerCleanup';
import { downloadFreshUpdate,updateDownloadMessage } from '../lib/update-download';
import { releaseItems } from '../lib/release-notes';
import { newerVersion, loadUpdateNotice, saveUpdateNotice, clearUpdateNotice } from '../lib/update-notice';
import { useEffect, useRef, useState } from 'react';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { invoke } from '@tauri-apps/api/core';
import { relocationError, relocationMessage, installFailureMessage, type UpdateLocation } from '../lib/update-location';
import { getVersion } from '@tauri-apps/api/app';
import { listen } from '@tauri-apps/api/event';
import { Download, RefreshCw, X, CheckCircle2 } from 'lucide-react';
import { desktopBusy, useDesktopBusy } from '../lib/desktop-tasks';
type Phase = 'idle' | 'checking' | 'available' | 'latest' | 'downloading' | 'verifying' | 'ready' | 'installing' | 'restart' | 'error' | 'location' | 'complete' | 'cleanup';
export default function DesktopUpdater({ hideControls = false }: {
    hideControls?: boolean;
}) {
    const [errorDetails,setErrorDetails]=useState('');
    const [cleanupOpen, setCleanupOpen] = useState(false);
    const [open, setOpen] = useState(false), [phase, setPhase] = useState<Phase>('idle'), [version, setVersion] = useState(''), [target, setTarget] = useState(''), [notes, setNotes] = useState(''), [date, setDate] = useState(''), [error, setError] = useState(''), [downloaded, setDownloaded] = useState(0), [total, setTotal] = useState(0);
    const [location, setLocation] = useState<UpdateLocation | null>(null);
    const downloadedReady = useRef(false);
    const [transfer,setTransfer]=useState<TransferStats>();
    const [transferClock,setTransferClock]=useState(0);
    const transferStart=useRef(0),cancelRequested=useRef(false);
    useEffect(()=>{if(phase!=='downloading')return;const tick=()=>setTransferClock(performance.now());tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer)},[phase]);
    const dialog = useRef<HTMLElement>(null), update = useRef<UpdateHandle | null>(null), lock = useRef(false), alive = useRef(true), busy = useDesktopBusy();
    const initialization=useRef<Promise<unknown>|null>(null);
    const installedVersion = useRef(''), checking = useRef<Promise<boolean> | null>(null), lastCheck = useRef(0);
    async function checkLocation() { const place = await invoke<UpdateLocation>('update_location'); if (!place || typeof place.blocked !== 'boolean')
        throw new Error('无法确认安装位置，请重试'); setLocation(place); if (place.blocked) {
        setError('');
        setPhase('location');
        setOpen(true);
        return false;
    } return true; }
    async function checkNow(manual = false, forDownload = false): Promise<boolean> {
        if(initialization.current)await initialization.current;
        if (manual){setOpen(true);setErrorDetails('');}
        if (lock.current && !forDownload)
            return Boolean(update.current);
        if (checking.current)
            return checking.current;
        if (downloadedReady.current && update.current) {
            setPhase('ready');
            return true;
        }
        if (manual)
            setPhase('checking');
        const task = (async () => {
            lastCheck.current = Date.now();
            try {
                const found = await check({ timeout: 20000, headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' } });
                if (!alive.current) {
                    await found?.close();
                    return false;
                }
                if (found && newerVersion(found.version, installedVersion.current)) {
                    await update.current?.close().catch(() => { });
                    update.current = await wrapUpdate(found);
                    downloadedReady.current = false;
                    const notice = { version: found.version, notes: found.body || '功能改进与问题修复', date: found.date ? new Date(found.date).toLocaleDateString(getLocale()==='ja'?'ja-JP':getLocale()==='en'?'en-US':'zh-CN') : '' };
                    setTarget(notice.version);
                    setNotes(notice.notes);
                    setDate(notice.date);
                    saveUpdateNotice(notice);
                    setError('');
                    setPhase('available');
                    return true;
                }
                await found?.close();
                await update.current?.close().catch(() => { });
                update.current = null;
                setTarget('');
                clearUpdateNotice();
                setPhase(manual ? 'latest' : 'idle');
                return false;
            }
            catch (e) {
                if (alive.current) {
                    if (manual) {
                        setError(`暂时无法检查更新，请稍后重试。${String(e)}`);
                        setPhase('error');
                    }
                    else if (loadUpdateNotice(installedVersion.current))
                        setPhase('available');
                }
                return false;
            }
        })();
        checking.current = task;
        try {
            return await task;
        }
        finally {
            checking.current = null;
        }
    }
    useEffect(() => {
        alive.current = true;
        let disposed = false, timer: number | undefined;
        const boot=getVersion().then(async value => { if (disposed)
            return; installedVersion.current = value; setVersion(value); const saved = loadUpdateNotice(value); if (saved) {
            setTarget(saved.version);
            setNotes(saved.notes);
            setDate(saved.date);
            setPhase('available');
        }
        else {
            setTarget('');
            setPhase('idle');
        }
        const cached=await cachedUpdate().catch(()=>null);
        if(disposed){await cached?.close();return}
        if(cached&&!lock.current&&!checking.current){update.current=cached;downloadedReady.current=true;setTarget(cached.version);setNotes(cached.body||'功能改进与问题修复');setDate(cached.date?new Date(cached.date).toLocaleDateString(getLocale()==='ja'?'ja-JP':getLocale()==='en'?'en-US':'zh-CN'):'');setPhase('ready');saveUpdateNotice({version:cached.version,notes:cached.body||'功能改进与问题修复',date:''})}
        try {
            localStorage.setItem('lightvid-seen-version', value);
            localStorage.removeItem('lightvid-update-target');
        }
        catch { } ; timer = window.setTimeout(() => { if (!dialog.current)
            void checkNow(false); }, 5000); }).catch(() => { });
        initialization.current=boot;void boot.finally(()=>{if(initialization.current===boot)initialization.current=null});
        const refresh = () => { if (!initialization.current&&!dialog.current && installedVersion.current && Date.now() - lastCheck.current > 60000)
            void checkNow(false); };
        const interval = window.setInterval(refresh, 30 * 60 * 1000);
        window.addEventListener('focus', refresh);
        window.addEventListener('online', refresh);
        let off: (() => void) | undefined;
        void listen('desktop:check-update', () => void checkNow(true)).then(fn => { if (disposed)
            fn();
        else
            off = fn; }).catch(() => { });
        return () => { alive.current = false; disposed = true; clearTimeout(timer); clearInterval(interval); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh); off?.(); if (!lock.current) {
            void update.current?.close();
            update.current = null;
        } };
    }, []);
    async function startUpdate() {
        if(initialization.current){setOpen(true);setPhase('checking');await initialization.current;if(downloadedReady.current){setPhase('ready');setOpen(true);return}}
        if (lock.current) {
            setOpen(true);
            return;
        }
        if (checking.current)
            await checking.current;
        if (phase === 'restart') {
            try {
                await relaunch();
            }
            catch (e) {
                setError(String(e));
                setOpen(true);
            }
            return;
        }
        if (downloadedReady.current) {
            if (desktopBusy()) {
                setPhase('ready');
                setOpen(true);
            }
            else
                await install();
            return;
        }
        await download();
    }
    async function download() {
        if (lock.current)
            return;
        lock.current = true;
        setErrorDetails('');
        setError('');
        cancelRequested.current=false;
        setPhase('checking');
        try {
            if (!await checkLocation())
                return;
            await downloadFreshUpdate(async () => {
                if(cancelRequested.current)throw Error('更新下载已停止');
                if (!await checkNow(false, true) || !update.current)
                    throw new Error('无法获取最新更新，请稍后重试。');
                return update.current;
            }, async (current) => {
                transferStart.current=performance.now();setTransfer(undefined);setTransferClock(transferStart.current);
                setPhase('downloading');
                setDownloaded(0);
                setTotal(0);
                let bytes = 0, expected=0;
                await current.download(event => { if (event.event === 'Started') {
                    setTotal(event.data.contentLength || 0);
                    bytes = 0;expected=event.data.contentLength||0;
                }
                else if (event.event === 'Progress') {
                    bytes += event.data.chunkLength;
                    setDownloaded(bytes);
                    const sample={received:bytes,total:expected,stage:'download' as const},now=performance.now();
                    setTransfer(old=>sampleTransfer(old,sample,now));
                }
                else if (event.event === 'Finished'||event.event==='Verifying') {
                    setPhase('verifying');
                } });
            });
            downloadedReady.current = true;
            setPhase('ready');
        }
        catch (e) {
            setError(cancelRequested.current?'':updateDownloadMessage(e));
            setErrorDetails(cancelRequested.current?'':String(e));
            setPhase('available');
            setOpen(true);
        }
        finally {
            lock.current = false;
        }
    }
    async function install() {
        if (lock.current || desktopBusy())
            return;
        const current = update.current;
        if (!current)
            return;
        lock.current = true;
        setErrorDetails('');
        setError('');
        setPhase('installing');
        try {
            if (!await checkLocation())
                return;
            await current.install();
            try {
                localStorage.setItem('lightvid-update-target', current.version);
            }
            catch { }
            ;
            clearUpdateNotice();
            setPhase('restart');
            try {
                await relaunch();
            }
            catch (e) {
                setError(`更新已安装，自动重启失败，请退出后重新打开轻影。${String(e)}`);
            }
        }
        catch (e) {
            if(/signature|签名|校验/i.test(String(e))){downloadedReady.current=false;setError('更新包校验失败，请重新下载。');setPhase('available');}
            else if(/更新缓存不可用/i.test(String(e))){downloadedReady.current=false;setError('更新包已失效，请重新下载。');setPhase('available');}
            else if (relocationError(e)) {
                setError('');
                setPhase('location');
            }
            else {
                setError(installFailureMessage(e));
                setPhase('ready');
            }
        }
        finally {
            lock.current = false;
        }
    }
    useEffect(() => { if (!open)
        return; const previous = document.activeElement as HTMLElement | null; dialog.current?.focus(); return () => previous?.focus(); }, [open]);
    function dismiss() { setOpen(false); }
    useEffect(() => { const check = () => void checkNow(true), cleanup = () => setCleanupOpen(true); window.addEventListener('lightvid:check-update', check); window.addEventListener('lightvid:installer-cleanup', cleanup); return () => { window.removeEventListener('lightvid:check-update', check); window.removeEventListener('lightvid:installer-cleanup', cleanup); }; }, []);
    const locked = phase === 'installing', percent = total ? Math.min(100, Math.floor(downloaded / total * 100)) : null;
    const visible = Boolean(target) && newerVersion(target, version);
    const badgeText = phase === 'downloading' && transferStalled(transfer,transferStart.current,transferClock) ? '下载暂时停滞' : phase === 'downloading' ? `正在下载${percent === null ? '' : ` ${percent}%`}` : phase === 'verifying' ? '正在校验…' : phase === 'installing' ? '正在安装…' : phase === 'restart' ? '重启完成更新' : downloadedReady.current ? '安装并重启' : '下载更新';
    return <>{cleanupOpen && <WorkbenchPanel title={t("文件清理")} className="file-management-panel" onClose={() => setCleanupOpen(false)}><InstallerCleanup /></WorkbenchPanel>}{visible && !hideControls && <div className="desktop-update-controls desktop-update-notice"><button className="desktop-update-entry" disabled={phase === 'installing'} onClick={() => void startUpdate()} aria-label={t("{0} · 轻影 {1}", [badgeText, target])}><span className="update-notice-icon">{downloadedReady.current || phase === 'restart' ? <RefreshCw size={15}/> : <Download size={15}/>}</span><span className="update-notice-copy"><span>{uiLabel(badgeText)}</span>{phase==='downloading'&&<small>{byteLabel(downloaded)}{!transferStalled(transfer,transferStart.current,transferClock)&&transfer?.speed?` · ${byteLabel(transfer.speed)}/s`: ''}</small>}</span>{phase!=='downloading'&&<small>v{target}</small>}{['downloading', 'verifying', 'installing'].includes(phase) && <i className={percent === null || phase !== 'downloading' ? 'indeterminate' : ''}><span style={phase === 'downloading' && percent !== null ? { width: '100%', transform: `scaleX(${percent / 100})` } : { width: '32%' }}/></i>}</button></div>}{open && <div className="desktop-update-backdrop"><section ref={dialog} tabIndex={-1} onKeyDown={event => { if (event.key === 'Escape' && !locked) {
        event.preventDefault();
        dismiss();
    } if (event.key === 'Tab') {
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        const first = controls[0], last = controls.at(-1);
        if (!first) {
            event.preventDefault();
            return;
        }
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
            event.preventDefault();
            last?.focus();
        }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) {
            event.preventDefault();
            first.focus();
        }
    } }} className="desktop-update-dialog" role="dialog" aria-modal="true" aria-labelledby="update-title"><button className="icon-button update-close" disabled={locked} aria-label={t("关闭更新窗口")} onClick={() => dismiss()}><X size={18}/></button><h2 id="update-title">{phase === 'complete' ? t("轻影 {0} 已就绪", [version]) : phase === 'cleanup' ? t("文件清理") : phase === 'location' ? t("请先完成应用安装") : phase === 'latest' ? t("已是最新版本") : target ? t("轻影 {0}", [target]) : t("软件更新")}</h2><p className="update-current">{t("当前版本")}{version || '…'}{date ? t(" · 新版发布于 {0}", [date]) : ''}</p><div className="update-body">{phase === 'checking' && <p role="status">{t("正在检查新版本…")}</p>}{phase === 'latest' && <p><CheckCircle2 size={16}/>{t("已检查，目前没有新版本。")}</p>}{(target || phase === 'complete') && <details className="update-release-details" open={phase === 'available' || phase === 'complete'}><summary>{t("本次更新")}</summary><ol className="update-notes">{releaseItems(notes).map((item, i) => <li key={i}>{uiLabel(item)}</li>)}</ol></details>}{phase === 'complete' && <p><CheckCircle2 size={16}/>{t("更新完成。")}</p>}{(phase === 'complete' || phase === 'cleanup') && <InstallerCleanup installersOnly={phase === 'complete'}/>}{phase === 'location' && <div className="update-location-help" role="status"><p>{uiLabel(relocationMessage)}</p><ol><li>{t("将轻影.app 拖入“应用程序”文件夹。")}</li><li>{t("退出当前从安装镜像打开的轻影。")}</li><li>{t("从“应用程序”打开轻影，再检查更新。")}</li></ol>{location?.path && <small>{t("当前运行位置：")}{location.path}</small>}</div>}{error && <><p className="tool-error" role="alert">{uiError(error)}</p>{errorDetails&&<details className="update-error-details"><summary>{t('查看错误详情')}</summary><pre>{errorDetails}</pre></details>}</>}{['downloading', 'verifying', 'installing'].includes(phase) && <div className="update-transfer" data-phase={phase}><div className="update-transfer-heading"><span className="update-transfer-icon">{phase === 'installing' ? <RefreshCw size={23}/> : phase === 'verifying' ? <CheckCircle2 size={23}/> : <Download size={23}/>}</span><div><strong>{phase === 'verifying' ? t("正在校验更新") : phase === 'installing' ? t("正在安装更新") : t("正在下载更新")}</strong><span>{phase === 'downloading' ? `${(downloaded / 1024 / 1024).toFixed(1)} MB${total ? ` / ${(total / 1024 / 1024).toFixed(1)} MB` : ''}` : phase === 'verifying' ? t("确认更新包完整、安全") : t("完成后将重新打开轻影")}</span></div>{phase === 'downloading' && percent !== null && <b>{percent}<small>%</small></b>}</div><div className={`update-transfer-track ${phase !== 'downloading' || percent === null ? 'indeterminate' : ''}`} role="progressbar" aria-label={phase === 'downloading' ? t("更新下载进度") : phase === 'verifying' ? t("校验更新") : t("安装更新")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={phase === 'downloading' ? percent ?? undefined : undefined}><span style={phase === 'downloading' && percent !== null ? { width: '100%', transform: `scaleX(${percent / 100})` } : { width: '32%' }}/></div>{phase==='downloading'&&<TransferStatus showBytes={false} stats={transfer} started={transferStart.current} now={transferClock}/>}<div className="update-transfer-steps" aria-hidden="true"><span className={phase === 'downloading' ? 'current' : 'done'}>{t("1 下载")}</span><i /><span className={phase === 'verifying' ? 'current' : phase === 'installing' ? 'done' : ''}>{t("2 校验")}</span><i /><span className={phase === 'installing' ? 'current' : ''}>{t("3 安装重启")}</span></div><p>{phase === 'installing' ? t("正在安装，请勿退出轻影。") : phase === 'verifying' ? t("校验完成后，由你选择何时安装。") : t("下载期间可以继续使用轻影。")}</p></div>}{phase === 'ready' && <p>{t("更新包已下载并通过签名校验。安装会重启轻影，保留你的文件和记录。")}</p>}{busy && phase === 'ready' && <p role="status">{t("有任务正在处理，请等待全部任务结束后再安装。")}</p>}{phase === 'restart' && <p role="status">{t("更新已安装，请重新打开轻影。")}</p>}</div><div className="update-actions">{phase==='downloading'&&<button className="secondary-button" onClick={()=>{cancelRequested.current=true;void stopUpdateDownload().catch(e=>setError(String(e)))}}>{t('停止下载')}</button>}{phase === 'location' && <button className="primary-button" onClick={() => void invoke('update_open_applications').catch(e => setError(String(e)))}>{t("打开应用程序文件夹")}</button>}{phase === 'available' && <button className="primary-button" onClick={() => void download()}><Download size={16}/>{error ? t("重新下载") : t("下载更新")}</button>}{phase === 'ready' && <button className="primary-button" disabled={busy} onClick={() => void install()}><RefreshCw size={16}/>{error ? t("重试安装") : t("安装并重启")}</button>}{(phase === 'error' || phase === 'location') && <button className="primary-button" onClick={() => void checkNow()}>{t("重新检查")}</button>}{!locked && <button className={['complete', 'latest', 'cleanup'].includes(phase) ? 'primary-button update-start-button' : 'quiet-button'} onClick={() => dismiss()}>{phase === 'complete' ? t("开始使用") : phase === 'latest' || phase === 'cleanup' ? t("完成") : phase === 'downloading' || phase === 'verifying' ? t("后台下载") : t("稍后")}</button>}</div></section></div>}</>;
}
