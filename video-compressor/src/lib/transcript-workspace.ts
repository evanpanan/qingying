import type { DownloadData } from './media'
import type { TranscriptResult } from './transcript'
import { readWorkspaceValue, writeWorkspaceValue } from './workspace-session'

export interface TranscriptWorkspace {
  title: string
  result: TranscriptResult | null
  recordId: number | false
  view: 'media' | 'transcript'
  language: string
  partial: boolean
  input?: string
  sourceUrl?: string
  data?: DownloadData | null
  selected?: number
  outputFormat?: 'original' | 'mp3'
}
export function validTranscript(value: unknown): value is TranscriptResult {
  const result = value as TranscriptResult | null
  return Boolean(result && typeof result.text === 'string' && typeof result.srt === 'string' && Array.isArray(result.rows) && result.rows.every(row => row && typeof row.text === 'string' && Number.isFinite(row.start) && Number.isFinite(row.end)))
}
export function restoreTranscriptWorkspace(scope: string): TranscriptWorkspace | null {
  try {
    const saved = JSON.parse(readWorkspaceValue('transcript:' + scope))
    const value = saved?.value as TranscriptWorkspace
    if (saved?.version !== 1 || !value || typeof value.title !== 'string' || typeof value.language !== 'string' || typeof value.partial !== 'boolean') return null
    if (!['media', 'transcript'].includes(value.view) || !(value.recordId === false || Number.isFinite(value.recordId))) return null
    if (value.result !== null && !validTranscript(value.result)) return null
    if (value.input !== undefined && typeof value.input !== 'string' || value.sourceUrl !== undefined && typeof value.sourceUrl !== 'string') return null
    if (value.data) {
      const data = value.data
      if (!['video','audio','image'].includes(data.type) || typeof data.platformName !== 'string') return null
      if (data.title !== undefined && typeof data.title !== 'string' || data.author !== undefined && typeof data.author !== 'string') return null
      if (data.formats && (!Array.isArray(data.formats) || !data.formats.every(format => format && ['id','label','url','ext'].every(key => typeof format[key as keyof typeof format] === 'string')))) return null
      if (data.images && (!Array.isArray(data.images) || !data.images.every(image => typeof image?.url === 'string'))) return null
    }
    return value
  } catch { return null }
}
export function saveTranscriptWorkspace(scope: string, value: TranscriptWorkspace): void {
  writeWorkspaceValue('transcript:' + scope, JSON.stringify({ version: 1, value }))
}
export function clearTranscriptWorkspace(scope: string): void {
  writeWorkspaceValue('transcript:' + scope, '')
}
