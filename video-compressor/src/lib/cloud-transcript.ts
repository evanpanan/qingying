import type { TranscriptResult } from './transcript'

export function pcmWav(samples: Float32Array): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2), view = new DataView(bytes.buffer)
  const tag = (at: number, text: string) => bytes.set(new TextEncoder().encode(text), at)
  tag(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); tag(8, 'WAVE'); tag(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, 'data'); view.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, i) => { const value = Number.isFinite(sample) ? Math.max(-1, Math.min(1, sample)) : 0; view.setInt16(44 + i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true) })
  return bytes
}

export function speechChunks(samples: Float32Array): Float32Array[] {
  const chunks: Float32Array[] = [], maximum = 90 * 16000, window = 3200
  for (let start = 0; start < samples.length;) {
    let end = Math.min(samples.length, start + maximum)
    if (end < samples.length) {
      // Prefer a quiet boundary near the limit rather than cutting a spoken word.
      for (let candidate = end; candidate >= end - 8 * 16000; candidate -= window) {
        let energy = 0
        for (let i = candidate - window; i < candidate; i++) energy += samples[i] ** 2
        if (energy / window < .000064) { end = candidate; break }
      }
    }
    chunks.push(samples.subarray(start, end)); start = end
  }
  return chunks
}

export async function cloudTranscript(samples: Float32Array, signal: AbortSignal,
  report: (completed: number, total: number, text: string) => void, request: typeof fetch = fetch): Promise<TranscriptResult> {
  const chunks = speechChunks(samples), count = chunks.length
  if (!count) throw Error('未读取到语音，请确认视频包含音轨')
  const texts = Array<string>(count).fill(''); let cursor = 0, completed = 0
  const pending = new AbortController()
  const combined = AbortSignal.any([signal, pending.signal])
  async function worker() {
    while (cursor < count) {
      combined.throwIfAborted()
      const index = cursor++, wav = pcmWav(chunks[index])
      const response = await request('/api/transcribe', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'audio/wav' }, body: new Blob([wav.buffer as ArrayBuffer], { type: 'audio/wav' }), signal: combined })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.ok || typeof data.text !== 'string' || !data.text.trim()) {
        throw Error(data?.code === 'CONFIG_MISSING' ? '语音识别服务尚未配置' : data?.code === 'SERVICE_BUSY' ? '语音识别服务繁忙，请稍后重试' : '语音识别失败，请重试')
      }
      texts[index] = data.text.trim(); completed++
      let prefix = 0; while (prefix < count && texts[prefix]) prefix++
      report(completed, count, texts.slice(0, prefix).join('\n'))
    }
  }
  try { await Promise.all(Array.from({ length: Math.min(2, count) }, worker)) }
  catch (error) { pending.abort(); throw error }
  signal.throwIfAborted()
  return { text: texts.join('\n'), rows: [], srt: '', timing: 'none' }
}
