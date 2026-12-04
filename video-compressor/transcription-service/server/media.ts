import { publicUrl, openPublic, mediaReferer } from '../../api/proxy.js'
import { mkdtemp, writeFile, readFile, rm, stat } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { ApiError, type Segment } from './contracts.js'
const exec = promisify(execFile), mediaRequire = createRequire(import.meta.url)
const ffmpeg = () => process.platform === 'linux' ? mediaRequire.resolve('@ffmpeg-installer/linux-x64/ffmpeg') : '/opt/homebrew/bin/ffmpeg'
export async function mediaStream(url: string, maxBytes: number, subtitle = false) {
  const signal = AbortSignal.timeout(90_000)
  try {
    let target = await publicUrl(url)
    for (let hop = 0; hop < 6; hop++) {
      const referer = mediaReferer(target.url.hostname)
      const stream = await openPublic(target, { 'User-Agent': 'Mozilla/5.0', ...(referer ? { Referer: referer } : {}) }, signal)
      if ([301,302,303,307,308].includes(stream.statusCode || 0)) {
        const next = stream.headers.location; stream.destroy()
        if (!next) break
        target = await publicUrl(new URL(next, target.url).href); continue
      }
      const mime = stream.headers['content-type'] || ''
      if (stream.statusCode !== 200 || !(subtitle ? /^(text\/(vtt|plain)|application\/(json|x-subrip|octet-stream))/i : /^(audio\/|video\/|application\/octet-stream)/i).test(mime)) { stream.destroy(); throw new ApiError('MEDIA_UNAVAILABLE') }
      if (Number(stream.headers['content-length']) > maxBytes) { stream.destroy(); throw new ApiError('MEDIA_TOO_LARGE') }
      let size = 0
      const bound = new Transform({ transform(chunk, _enc, cb) { size += chunk.length; cb(size > maxBytes ? new ApiError('MEDIA_TOO_LARGE') : null, chunk) } })
      stream.on('error', () => bound.destroy(new ApiError('MEDIA_UNAVAILABLE')))
      bound.on('close', () => stream.destroy())
      return stream.pipe(bound)
    }
    throw new ApiError('MEDIA_UNAVAILABLE')
  } catch (e) { throw e instanceof ApiError ? e : new ApiError(signal.aborted ? 'TIMEOUT' : 'MEDIA_UNAVAILABLE') }
}
const clean = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim()
const seconds = (s: string) => s.replace(',', '.').split(':').reduce((n,v) => n * 60 + Number(v), 0)
export function parseCaptions(text: string, ext: string): Segment[] {
  const segments: Segment[] = []
  const add = (start: number, end: number, text: string) => { if (text && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start) segments.push({ start, end, text }) }
  if (ext === 'json3') {
    for (const event of JSON.parse(text).events || []) add(event.tStartMs / 1000, (event.tStartMs + event.dDurationMs) / 1000, clean((event.segs || []).map((s: any) => s.utf8 || '').join('')))
  } else for (const cue of text.replaceAll('\r','').split(/\n\s*\n/)) {
    const lines = cue.split('\n'), at = lines.findIndex(s => s.includes('-->')), match = lines[at]?.match(/([\d:]+[.,]\d+)\s*-->\s*([\d:]+[.,]\d+)/)
    if (match) add(seconds(match[1]), seconds(match[2]), clean(lines.slice(at+1).join(' ')))
  }
  return segments.sort((a,b) => a.start - b.start).slice(0, 50_000)
}
export async function captions(url: string, ext: string) {
  const stream = await mediaStream(url, 2 * 1024 * 1024, true), parts: Buffer[] = []
  for await (const part of stream) parts.push(Buffer.from(part))
  return parseCaptions(Buffer.concat(parts).toString('utf8'), ext)
}
export type AudioChunk = { start: number; end: number; opus: string }
export async function prepareAudio(url: string, maxDuration: number) {
  const dir = await mkdtemp(join(tmpdir(), 'lightvid-task-'))
  try {
    const input = join(dir,'source'), pcm = join(dir,'audio.pcm')
    await pipeline(await mediaStream(url, 200 * 1024 * 1024), createWriteStream(input, { mode: 0o600 }))
    // No remote URLs or shell interpolation reach FFmpeg. Decode only local media.
    await exec(ffmpeg(), ['-nostdin','-v','error','-i',input,'-vn','-t',String(maxDuration + 1),'-ac','1','-ar','16000','-f','s16le',pcm], { timeout: 180_000, maxBuffer: 1024 })
    const duration = (await stat(pcm)).size / 32000
    if (!duration) throw new ApiError('NO_SPEECH')
    if (duration > maxDuration) throw new ApiError('DURATION_LIMIT')
    const chunks: AudioChunk[] = []
    for (let start = 0; start < duration; start += 90) {
      const path = join(dir,`part-${chunks.length}.ogg`), end = Math.min(duration,start+90)
      await exec(ffmpeg(), ['-nostdin','-v','error','-f','s16le','-ar','16000','-ac','1','-ss',String(start),'-i',pcm,'-t',String(end-start),'-c:a','libopus','-b:a','24k',path], { timeout: 30_000, maxBuffer: 1024 })
      chunks.push({ start, end, opus: (await readFile(path)).toString('base64') })
    }
    return { duration, chunks }
  } catch (e) { throw e instanceof ApiError ? e : new ApiError('MEDIA_UNAVAILABLE') }
  finally { await rm(dir, { recursive: true, force: true }) }
}
export async function chunkWav(chunk: AudioChunk) {
  const dir = await mkdtemp(join(tmpdir(),'lightvid-chunk-'))
  try {
    const input = join(dir,'audio.ogg'), output = join(dir,'audio.wav')
    await writeFile(input, Buffer.from(chunk.opus,'base64'), { mode: 0o600 })
    await exec(ffmpeg(), ['-nostdin','-v','error','-i',input,'-ac','1','-ar','16000','-c:a','pcm_s16le',output], { timeout: 30_000, maxBuffer: 1024 })
    return await readFile(output)
  } catch { throw new ApiError('MEDIA_UNAVAILABLE') }
  finally { await rm(dir,{recursive:true,force:true}) }
}
