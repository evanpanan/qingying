import { workerAuthorized } from '../server/worker-auth.js'
import { createHash } from 'node:crypto'
import { recognizeDeepSeek, SpeechError, wavDuration } from '../server/deepseek-asr.js'

export const config = { maxDuration: 60 }
const origins = new Set(['https://www.lightvid.app', 'https://lightvid.app'])
const quota = new Map<string, { count: number; until: number }>()
const cache = new Map<string, { until: number; result: Awaited<ReturnType<typeof recognizeDeepSeek>> }>()
let active = 0

// Instance-local limits/cache complement platform protections; never claim a global quota.
export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Robots-Tag', 'noindex')
  if (req.method === 'GET') return res.status(200).json({ ok: true, available: Boolean(process.env.DEEPSEEK_API_KEY) })
  if (req.method !== 'POST') return res.status(405).end()
  const worker = workerAuthorized(req.headers.authorization)
  if (req.headers.authorization && !worker) return res.status(401).json({ ok: false, code: 'UNAUTHORIZED' })
  if (!worker && !origins.has(req.headers.origin)) return res.status(403).json({ ok: false, code: 'ORIGIN_DENIED' })
  if (!process.env.DEEPSEEK_API_KEY) return res.status(503).json({ ok: false, code: 'CONFIG_MISSING' })
  if (req.headers['content-type']?.split(';')[0] !== 'audio/wav') return res.status(415).json({ ok: false, code: 'INVALID_AUDIO' })
  const length = Number(req.headers['content-length'])
  if (!Number.isSafeInteger(length) || length < 44 || length > 3_840_128) return res.status(413).json({ ok: false, code: 'INVALID_AUDIO' })
  const now = Date.now()
  for (const [key, item] of quota) if (item.until < now) quota.delete(key)
  for (const [key, item] of cache) if (item.until < now) cache.delete(key)
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0]
  const key = createHash('sha256').update(worker ? 'authorized-worker' : ip).digest('hex')
  const usage = quota.get(key) ?? { count: 0, until: now + 3600_000 }
  if (active >= 4 || usage.count >= (worker ? 240 : 60) || quota.size >= 4096 && !quota.has(key)) {
    res.setHeader('Retry-After', '60')
    return res.status(429).json({ ok: false, code: 'SERVICE_BUSY' })
  }
  usage.count++; quota.set(key, usage); active++
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 50_000)
  const disconnect = () => { if (!res.writableEnded) controller.abort() }
  res.on('close', disconnect)
  try {
    let audio: Buffer
    if (Buffer.isBuffer(req.body)) audio = req.body
    else {
      const parts: Buffer[] = []; let size = 0
      for await (const chunk of req) {
        const part = Buffer.from(chunk); size += part.length
        if (size > length) throw new SpeechError('INVALID_AUDIO')
        parts.push(part)
      }
      audio = Buffer.concat(parts)
    }
    if (audio.length !== length) throw new SpeechError('INVALID_AUDIO')
    wavDuration(audio)
    const digest = createHash('sha256').update(audio).digest('hex')
    const hit = cache.get(digest)
    if (hit) return res.status(200).json({ ok: true, ...hit.result, cached: true })
    const result = await recognizeDeepSeek(audio, process.env.DEEPSEEK_API_KEY, controller.signal)
    if (cache.size >= 128) cache.delete(cache.keys().next().value!)
    cache.set(digest, { until: Date.now() + 600_000, result })
    return res.status(200).json({ ok: true, ...result })
  } catch (error) {
    const code = error instanceof SpeechError ? error.code : controller.signal.aborted ? 'TIMEOUT' : 'REQUEST_FAILED'
    if (!res.destroyed) res.status(code === 'INVALID_AUDIO' ? 400 : 502).json({ ok: false, code })
  } finally {
    active--; clearTimeout(timer); res.off('close', disconnect)
  }
}
