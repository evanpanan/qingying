import { t, uiMessage } from '../i18n/core'
import { processingState } from '../lib/processing-state'
import { Check } from 'lucide-react'
import './processing-status.css'
export function ThinkingDots() { return <span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span> }
export function TextSkeleton() { return <div className="text-skeleton" aria-hidden="true"><span /><span /><span /><span /><span /><small>{t('文案将在这里呈现')}</small></div> }
export default function ProcessingStatus({ kind = 'transcript', status, progress }: {
  kind?: 'parse' | 'transcript'; status: string; progress?: number
}) {
  const { stage, title, value, file } = processingState(kind, status, progress)
  const progressLabel = file ? t('模型文件 {0}%', [value]) : value === undefined ? undefined : t('处理进度 {0}%', [value])
  return <div className="processing-status" role="status" aria-label={t(title)}>
    <div className="processing-heading"><span className="processing-orbit" aria-hidden="true"><i /><i /><i /></span><strong key={t(title)}>{t(title)}</strong>{value !== undefined && <span className="processing-inline-value" aria-hidden="true">{value}%</span>}<ThinkingDots /></div>
    <div className="processing-rail" role="progressbar" aria-label={file ? t('模型下载进度') : t('当前阶段进度')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-valuetext={progressLabel}>
      {value === undefined ? <span className="processing-beam" /> : <span className="processing-fill" style={{ transform: `scaleX(${value / 100})` }} />}
    </div>
    {kind === 'parse' ? <small className="processing-detail">{t('正在查找可用的视频与音频')}</small> : <div className="processing-stages">
      {[t('读取视频'), t('准备模型'), t('识别语音')].map((text, i) => <span key={i} data-state={i < stage ? 'done' : i === stage ? 'active' : 'waiting'} aria-current={i === stage ? 'step' : undefined}>{i < stage ? <Check size={11} aria-hidden="true" /> : <i aria-hidden="true" />}{text}</span>)}
      {progressLabel && <b>{progressLabel}</b>}
    </div>}
    <span className="sr-only">{uiMessage(status)}</span>
  </div>
}
