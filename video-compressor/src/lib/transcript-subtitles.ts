import type { DownloadData } from './media'
import type { TranscriptResult } from './transcript'
import { subtitles } from '../../desktop-ai/translation-core.mjs'

const clean = (text: string) => text.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim()
const seconds = (time: string) => time.replace(',', '.').split(':').reduce((sum, value) => sum * 60 + Number(value), 0)
export function parseSubtitle(text: string, ext: string): TranscriptResult | null {
  const rows: TranscriptResult['rows'] = []
  if (ext === 'json3') {
    const data = JSON.parse(text)
    for (const event of data.events ?? []) {
      const value = clean((event.segs ?? []).map((seg: { utf8?: string }) => seg.utf8 ?? '').join(''))
      const start = Number(event.tStartMs) / 1000, end = start + Number(event.dDurationMs) / 1000
      if (value && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start) rows.push({ start, end, text: value })
    }
  } else {
    for (const cue of text.replaceAll('\r', '').split(/\n\s*\n/)) {
      const lines = cue.split('\n'), at = lines.findIndex(line => line.includes('-->'))
      const time = lines[at]?.match(/([\d:]+[.,]\d+)\s*-->\s*([\d:]+[.,]\d+)/)
      if (!time) continue
      const start = seconds(time[1]), end = seconds(time[2]), value = clean(lines.slice(at + 1).join(' '))
      if (value && Number.isFinite(start) && Number.isFinite(end) && end > start && start >= 0) rows.push({ start, end, text: value })
    }
  }
  if (!rows.length) return null
  return { rows, text: rows.map(row => row.text).join('\n'), srt: subtitles(rows) }
}

export async function existingTranscript(data: DownloadData, language: string, signal: AbortSignal): Promise<TranscriptResult | null> {
  const aliases: Record<string, string> = { chinese: 'zh', english: 'en', japanese: 'ja', korean: 'ko' }
  const wanted = language === 'auto' ? data.metadata?.language : aliases[language] ?? language
  // Never choose a translated English track just because the spoken language is unknown.
  if (!wanted) return null
  const tracks = (data.subtitles ?? []).filter(track => ['vtt', 'srt', 'json3'].includes(track.ext ?? '') && track.language.split('-')[0] === wanted.split('-')[0])
    .sort((a, b) => Number(a.source !== 'manual') - Number(b.source !== 'manual')).slice(0, 2)
  for (const track of tracks) {
    try {
      const response = await fetch(`/api/proxy?subtitle=1&url=${encodeURIComponent(track.url)}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]) })
      if (!response.ok || !response.body) continue
      const reader = response.body.getReader(), parts: Uint8Array[] = []; let size = 0
      try { while (true) { const item = await reader.read(); if (item.done) break; size += item.value.length; if (size > 2 * 1024 * 1024) throw Error('subtitle too large'); parts.push(item.value) } }
      finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
      const result = parseSubtitle(await new Blob(parts.map(part => part.slice().buffer as ArrayBuffer)).text(), track.ext!)
      if (result && (!data.metadata?.duration || result.rows.at(-1)!.end >= data.metadata.duration * .9)) return result
    } catch (error) { if (signal.aborted) throw error }
  }
  return null
}
