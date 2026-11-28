import { lazy, Suspense, useEffect, useState } from 'react'
import StudioNav from './components/StudioNav'
import Landing from './pages/Landing'
import { useDesktopLinks } from './lib/desktop'
import { isTauri } from './lib/env'
import DesktopApp from './components/DesktopApp'
import type { Page } from './types'

const Converter = lazy(() => import('./pages/Convert'))
const Transcript = lazy(() => import('./pages/Transcript'))
const Cleanup = lazy(() => import('./pages/Cleanup'))
const Compressor = lazy(() => import('./components/Compressor'))
function currentPage(): Page {
  const name = window.location.hash.slice(1)
  return ['home', 'download', 'convert', 'compress', 'cleanup', 'transcribe'].includes(name) ? name as Page : 'home'
}

function WebApp() {
  useDesktopLinks()
  const [page, setPage] = useState<Page>(currentPage)
  const [visited, setVisited] = useState<Set<Page>>(() => new Set([currentPage()]))
  useEffect(() => {
    const handle = () => { const next = currentPage(); setPage(next); setVisited((old) => new Set([...old, next])) }
    window.addEventListener('hashchange', handle)
    return () => window.removeEventListener('hashchange', handle)
  }, [])
  function navigate(next: Page) {
    setPage(next)
    setVisited((old) => new Set([...old, next]))
    window.location.hash = next
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  // 保持任务组件挂载，切换工具不打断下载或转换。
  return (
    <div className="studio">
      <StudioNav page={page} onNavigate={navigate} />
      <div hidden={page !== 'home' && page !== 'download'}><Landing onNavigate={navigate} /></div>
      <Suspense fallback={<div className="workspace-page"><span className="signal-bars"><i /><i /><i /></span></div>}>
        {visited.has('transcribe') && <div hidden={page !== 'transcribe'}><Transcript active={page==='transcribe'} /></div>}
        {visited.has('cleanup') && <div hidden={page !== 'cleanup'}><Cleanup /></div>}
        {visited.has('convert') && <div hidden={page !== 'convert'}><Converter active={page === 'convert'} /></div>}
        {visited.has('compress') && <div hidden={page !== 'compress'} className="legacy-tool"><div className="page-intro"><span className="eyebrow">03 / COMPRESS</span><h1>更轻一点，<em>分享快一点。</em></h1><p>视频留在本机，原文件保持不变。</p></div><Compressor active={page === 'compress'} /></div>}
      </Suspense>
    </div>
  )
}

export default function App() {
  return isTauri() ? <DesktopApp /> : <WebApp />
}

