import { createHash, createHmac, timingSafeEqual, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { ApiError } from './contracts.js'
export type Client = { id: string; keys: string[]; enabled?: boolean; jobsPerHour?: number; maxDurationSeconds?: number }
const hash = (value: string) => createHash('sha256').update(value).digest()
export function clients(): Client[] {
  try {
    const list = JSON.parse(process.env.LIGHTVID_API_CLIENTS || '[]') as Client[]
    if (!Array.isArray(list) || list.length > 50 || list.some(c => !/^[a-zA-Z0-9_-]{1,64}$/.test(c.id) || !Array.isArray(c.keys) || !c.keys.length || c.keys.some(k => typeof k !== 'string' || k.length < 32)) || new Set(list.map(c => c.id)).size !== list.length || new Set(list.flatMap(c => c.keys)).size !== list.flatMap(c => c.keys).length) throw Error()
    return list
  } catch { throw new ApiError('CONFIG_MISSING', 503) }
}
export function authenticate(header: string | null, list = clients()): Client {
  const match = /^Bearer ([^\s]{32,256})$/.exec(header || '')
  const candidate = hash(match?.[1] || '')
  let found: Client | undefined
  for (const client of list) for (const key of client.keys) if (timingSafeEqual(candidate, hash(key)) && client.enabled !== false && match) found = client
  if (!found) throw new ApiError('UNAUTHORIZED', 401)
  return found
}
function secret() {
  const key = process.env.LIGHTVID_TASK_SECRET || ''
  if (key.length < 43) throw new ApiError('CONFIG_MISSING', 503)
  return hash(key)
}
export function digest(...parts: string[]) { return createHmac('sha256', secret()).update(JSON.stringify(parts)).digest('base64url') }
export function taskId(client: string, runId: string) { return `${Buffer.from(runId).toString('base64url')}.${digest('task', client, runId)}` }
export function readTaskId(client: string, id: string) {
  if (!/^[A-Za-z0-9_-]{1,256}\.[A-Za-z0-9_-]{43}$/.test(id)) throw new ApiError('NOT_FOUND', 404)
  const [encoded, signature] = id.split('.'), run = Buffer.from(encoded, 'base64url').toString()
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(digest('task', client, run)))) throw new ApiError('NOT_FOUND', 404)
  return run
}
// The Workflow journal never receives a plaintext source/signed media URL.
export function seal(value: unknown) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', secret(), iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}
export function unseal<T>(value: string): T {
  const bytes = Buffer.from(value, 'base64'), decipher = createDecipheriv('aes-256-gcm', secret(), bytes.subarray(0, 12))
  decipher.setAuthTag(bytes.subarray(12, 28))
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString())
}
const hosts = /(^|\.)(youtube\.com|youtu\.be|douyin\.com|iesdouyin\.com|xiaohongshu\.com|xhslink\.com|bilibili\.com|b23\.tv|kuaishou\.com|gifshow\.com|tiktok\.com|instagram\.com|twitter\.com|x\.com)$/i
export function sourceUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 4096) throw new ApiError('INVALID_REQUEST')
  let url: URL
  try { url = new URL(value) } catch { throw new ApiError('INVALID_REQUEST') }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.test(url.hostname)) throw new ApiError('INVALID_REQUEST')
  url.hash = ''
  // Tracking parameters cannot create a second billable job for the same source.
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|si$|s$|from$|share_|a$)/i.test(key)) url.searchParams.delete(key)
  url.searchParams.sort()
  return url.href
}
export function limits(client: Client) {
  const bounded = (value: number | undefined, fallback: number, max: number) => Number.isInteger(value) && value! > 0 ? Math.min(value!, max) : fallback
  return { jobs: bounded(client.jobsPerHour, 10, 100), duration: bounded(client.maxDurationSeconds, 1800, 7200) }
}
