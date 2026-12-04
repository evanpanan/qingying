import { createHash, timingSafeEqual } from 'node:crypto'
export function workerAuthorized(header: unknown, raw = process.env.LIGHTVID_TRANSCRIPTION_WORKER_KEYS): boolean {
  if (typeof header !== 'string' || !/^Bearer [^\s]{32,256}$/.test(header)) return false
  const hash = (value: string) => createHash('sha256').update(value).digest()
  try {
    const keys: unknown = JSON.parse(raw || '[]')
    if (!Array.isArray(keys)) return false
    let valid = false
    for (const key of keys) if (typeof key === 'string' && key.length >= 32 && timingSafeEqual(hash(header.slice(7)), hash(key))) valid = true
    return valid
  } catch { return false }
}
