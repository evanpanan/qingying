import release from '../../release-notes.json'
import { readWorkspaceValue, writeWorkspaceValue } from '../lib/workspace-session'
import {t,uiLabel,uiMessage} from '../i18n/core'
import './product-simplify.css';
import DesktopMoreMenu from './DesktopMoreMenu';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { confirm } from '@tauri-apps/plugin-dialog';
import { invoke } from '@tauri-apps/api/core';
import { desktopBusy } from '../lib/desktop-tasks';
import StorageManager from './StorageManager';
import { useDesktopTasks } from '../lib/desktop-tasks';
import WorkbenchPanel from './WorkbenchPanel';
import { lazy, Suspense, useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { Download, ArrowLeftRight, Minimize2, PanelLeft, Eraser, FileText, Sparkles } from 'lucide-react';
import DownloadTool from './DownloadTool';
import DesktopUpdater from './DesktopUpdater';
import { useDesktopLinks } from '../lib/desktop';
import '../desktop.css';
import '../desktop-workspace.css';
const Creation = lazy(() => import('./AutoRemix'));
const Convert = lazy(() => import('../pages/Convert'));
const Transcript = lazy(() => import('../pages/Transcript'));
const Cleanup = lazy(() => import('../pages/Cleanup'));
const Compress = lazy(() => import('./Compressor'));
const tools = [
    { id: 'download', name: '视频下载', icon: Download },
    { id: 'cleanup', name: '画面修复', icon: Eraser },
    { id: 'convert', name: '格式转换', icon: ArrowLeftRight },
    { id: 'compress', name: '视频压缩', icon: Minimize2 },
    { id: 'transcribe', name: '文案提取', icon: FileText },
    { id: 'create', name: 'AI 创作', icon: Sparkles },
] as const;
type Tool = typeof tools[number]['id'];
function isTool(value: string): value is Tool { return tools.some(tool => tool.id === value); }
export default function DesktopApp() {
    useDesktopLinks();
    const [page, setPage] = useState<Tool>(() => { const saved = readWorkspaceValue('desktop-page'); return isTool(saved) ? saved : 'download'; });
    const [visited, setVisited] = useState<Set<Tool>>(() => new Set([page]));
    const [sidebar, setSidebar] = useState(true);
    const tasks = useDesktopTasks(), [tasksOpen, setTasksOpen] = useState(false);
    const [guidance, setGuidance] = useState(0);
    function navigate(next: Tool) {
        writeWorkspaceValue('desktop-page', next);
        window.dispatchEvent(new Event('lightvid:workspace-change'));
        setVisited(old => new Set([...old, next]));
        setPage(next);
    }
    useEffect(() => {
        let disposed = false;
        let off: (() => void) | undefined;
        void listen<string>('desktop:navigate', event => {
            if (isTool(event.payload))
                navigate(event.payload);
        }).then(unlisten => { if (disposed)
            unlisten();
        else
            off = unlisten; }).catch(console.error);
        return () => { disposed = true; off?.(); };
    }, []);
    useEffect(() => {
        const keydown = (event: KeyboardEvent) => {
            if (!(event.metaKey || event.ctrlKey) || event.altKey)
                return;
            const tool = tools[Number(event.key) - 1];
            if (tool) {
                event.preventDefault();
                navigate(tool.id);
            }
            if (event.key.toLowerCase() === 'l') {
                event.preventDefault();
                navigate('download');
                setGuidance(value => value + 1);
            }
        };
        window.addEventListener('keydown', keydown);
        return () => window.removeEventListener('keydown', keydown);
    }, []);
    useEffect(() => { const receive = (e: Event) => { const tool = (e as CustomEvent).detail; if (isTool(tool))
        navigate(tool); }; window.addEventListener('lightvid:navigate', receive); return () => window.removeEventListener('lightvid:navigate', receive); }, []);
    useEffect(() => { const open = () => navigate('transcribe'); window.addEventListener('lightvid:transcribe', open); return () => window.removeEventListener('lightvid:transcribe', open); }, []);
    useEffect(() => { let disposed = false, off: (() => void) | undefined; void getCurrentWindow().onCloseRequested(async (e) => { if (!desktopBusy())
        return; e.preventDefault(); if (await confirm(t('有任务尚未完成。关闭将停止当前任务，已保存的文件会保留。'), { title: t('停止任务并关闭轻影？'), kind: 'warning', okLabel: t('停止并关闭'), cancelLabel: t('继续处理') })) {
        await invoke('media_cancel_all');
        await getCurrentWindow().destroy();
    } }).then(fn => { if (disposed)
        fn();
    else
        off = fn; }).catch(() => { }); return () => { disposed = true; off?.(); }; }, []);
    const current = tools.find(tool => tool.id === page)!;
    return <div className="studio desktop-app" data-sidebar={sidebar}>
    <aside className="desktop-sidebar" aria-label={t("工具侧边栏")}>
      <div className="desktop-brand"><span className="brand-symbol"><svg viewBox="0 0 48 48" width="35" height="35" aria-hidden="true"><use href="/lightvid.svg?v=2#brand-mark"/></svg></span><strong>{t("轻影")}<span>LIGHTVID</span></strong></div>
      <div className="desktop-sidebar-label">{t("工具")}</div>
      <nav aria-label={t("媒体工具")}>{tools.filter(tool => tool.id !== 'transcribe').map((tool) => <button key={tool.id} data-tool={tool.id} aria-current={(page === tool.id || page === 'transcribe' && tool.id === 'download') ? 'page' : undefined} onClick={() => navigate(tool.id)}><tool.icon size={18}/><span>{uiLabel(tool.name)}</span></button>)}</nav>
      <div className="desktop-sidebar-bottom"><DesktopUpdater /><DesktopMoreMenu /><StorageManager hideEntry/></div>
    </aside>
    <section className="desktop-main">
      <header className="desktop-toolbar"><button className="icon-button" aria-label={sidebar ? t("隐藏侧边栏") : t("显示侧边栏")} aria-expanded={sidebar} onClick={() => setSidebar(value => !value)}><PanelLeft size={19}/></button><div><h1>{uiLabel(current.name)}</h1></div></header>
      <div className="desktop-content">
        <section hidden={page !== 'download'} aria-label={t("视频下载工作区")}><div className="desktop-section-heading"><h2>{t("新建下载")}</h2><span>{t("粘贴分享链接或整段文案 · ⌘L")}</span></div><DownloadTool guidanceKey={guidance}/></section>
        <Suspense fallback={<p role="status">{t("正在打开工具…")}</p>}>
          {visited.has('create') && <section hidden={page !== 'create'} aria-label={t('AI 创作工作区')}><Creation active={page === 'create'}/></section>}
          {visited.has('transcribe') && <section hidden={page !== 'transcribe'} aria-label={t("文案提取工作区")}><Transcript active={page === 'transcribe'}/></section>}
          {visited.has('convert') && <section hidden={page !== 'convert'} aria-label={t("格式转换工作区")}><Convert active={page === 'convert'}/></section>}
          {visited.has('cleanup') && <section hidden={page !== 'cleanup'} aria-label={t("画面修复工作区")}><Cleanup active={page === 'cleanup'}/></section>}
          {visited.has('compress') && <section hidden={page !== 'compress'} aria-label={t("视频压缩工作区")}><div className="desktop-compressor legacy-tool"><Compress active={page === 'compress'}/></div></section>}
        </Suspense>
      </div>
      <footer className="desktop-statusbar"><span>{t("轻影")} {release.version}</span><button className="quiet-button" onClick={() => setTasksOpen(true)}>{tasks.length ? t("{0} 个任务处理中", [tasks.length]) : t("任务中心")}</button></footer>
    </section>{tasksOpen && <WorkbenchPanel title={t("任务中心")} onClose={() => setTasksOpen(false)}>{tasks.length ? tasks.map((task, i) => <article className="task-center-item" key={i}><strong>{uiMessage(task.label)}</strong><progress max={100} value={task.progress || 0}/><button className="quiet-button" onClick={() => { if (isTool(task.tool))
        navigate(task.tool); setTasksOpen(false); }}>{t("返回任务／停止操作")}</button></article>) : <p>{t("当前没有正在处理的任务。")}</p>}</WorkbenchPanel>}
  </div>;
}
