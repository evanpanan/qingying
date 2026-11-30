// The desktop fallback uses LightVid's own website, never a third-party parser.
import { open, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { spawn } from 'node:child_process'

const SITE = 'https://www.lightvid.app'
const MAX_BYTES = 2 * 1024 ** 3
const extensions = new Set(['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi', 'mp3', 'm4a', 'ogg', 'opus', 'wav', 'flac', 'jpg', 'jpeg', 'png', 'webp', 'gif'])

export function publicLink(value) {
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
      !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || /\.(localhost|local|internal)\.?$/i.test(url.hostname)) throw new Error('请使用公开网站的 HTTPS 作品链接')
  return url.href
}

export async function extract(url, request = fetch) {
  const response = await request(`${SITE}/api/extract`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: publicLink(url) }), redirect: 'error', signal: AbortSignal.timeout(55000),
  })
  const json = await response.json()
  if (!response.ok || !json?.ok || !['video', 'audio', 'image'].includes(json.data?.type)) throw new Error(json?.error || '解析暂时不可用，请稍后重试')
  return json.data
}

export function selectMedia(data, options) {
  if (data.type === 'image') {
    const image = data.images?.[options.imageIndex ?? 0]
    if (!image?.url) throw new Error('未找到可下载的图片')
    return { url: publicLink(image.url), ext: 'jpg' }
  }
  if (options.expectedType === 'video' && options.outputFormat === 'original' && data.type !== 'video') throw new Error('此作品需要合并音画，请稍后重试')
  const formats = (data.formats || []).filter(f => !(options.expectedType === 'video' && options.outputFormat === 'original' && f.audioOnly))
  if (options.expectedType === 'video' && options.outputFormat === 'original' && !formats.length && data.formats?.length) throw new Error('此作品需要合并音画，请稍后重试')
  const media = formats.find(f => f.id === options.formatId) ||
    (options.outputFormat === 'mp3' && formats.find(f => f.audioOnly)) || formats[0] || { url: data.url, ext: 'mp4' }
  return { url: publicLink(media.url), ext: extensions.has(media.ext) ? media.ext : 'mp4' }
}

// Stream to disk with backpressure; incomplete responses are never exposed as finished files.
export async function saveMedia(media, target, request = fetch, progress = () => {}, transfer = () => {}) {
  const proxy = `${SITE}/api/proxy?url=${encodeURIComponent(publicLink(media.url))}`
  const part = `${target}.part`
  const chunkSize = 1024 ** 2
  let file, owned = false, received = 0, total = null, validator = '', mime = ''
  try {
    file = await open(part, 'wx'); owned = true
    while (true) {
      let completed = false, finished = false
      for (let attempt = 0; attempt < 3 && !completed; attempt++) {
        try {
          const headers = { Range: `bytes=${received}-${received + chunkSize - 1}` }
          if (validator) headers['If-Range'] = validator
          const response = await request(proxy, { headers, redirect: 'error', signal: AbortSignal.timeout(280000) })
          if (![200, 206].includes(response.status) || !response.body) {
            const error = new Error('下载失败，请重试')
            error.permanent = ![408, 429, 500, 502, 503, 504].includes(response.status)
            throw error
          }
          const contentType = (response.headers.get('content-type') || '').split(';')[0].toLowerCase()
          if (/text\/|application\/(json|xml|xhtml)/.test(contentType)) throw Object.assign(new Error('未收到有效的视频文件'), { permanent: true })
          let expected = Number(response.headers.get('content-length')) || null
          if (response.status === 206) {
            const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range') || '')
            const [start, end, size] = range ? range.slice(1).map(Number) : []
            const version = response.headers.get('etag') || response.headers.get('last-modified') || ''
            if (!range || start !== received || end < start || end >= size || end >= received + chunkSize ||
                (total !== null && total !== size) || (validator && version && validator !== version)) {
              await response.body.cancel()
              throw Object.assign(new Error('资源在下载期间发生变化，请重新解析'), { permanent: true })
            }
            total = size; expected = end - start + 1; validator ||= version
          } else {
            if (received) { await response.body.cancel(); throw Object.assign(new Error('资源不再支持分段下载，请重新解析'), { permanent: true }) }
            total = expected
          }
          if (total !== null && (!Number.isSafeInteger(total) || total <= 0 || total > MAX_BYTES)) {
            await response.body.cancel(); throw Object.assign(new Error('文件超过下载限制'), { permanent: true })
          }
          mime ||= contentType
          let segment = 0
          const chunks = []
          // Buffer only one range so interrupted bytes never contaminate the saved file.
          // A source ignoring Range is streamed straight to disk and restarted on failure.
          for await (const chunk of response.body) {
            segment += chunk.length
            if (received + segment > MAX_BYTES || (expected !== null && segment > expected)) throw Object.assign(new Error('文件大小不正确'), { permanent: true })
            if (response.status === 206) chunks.push(chunk)
            else await file.writeFile(chunk)
            transfer({received:received+segment,total:total||undefined})
            if (total) progress(Math.min(99, Math.floor((received + segment) / total * 100)))
          }
          if (!segment || (expected !== null && segment !== expected)) throw new Error('下载中断，请重试')
          for (const chunk of chunks) await file.writeFile(chunk)
          received += segment
          completed = true; finished = response.status === 200 || received === total
        } catch (error) {
          if (!received) { await file.truncate(0); await file.close(); file = await open(part, 'r+') }
          if (error.permanent || attempt === 2) throw error
        }
      }
      if (finished) break
    }
    await file.close(); file = undefined
    await rename(part, target)
    return { path: target, mime }
  } catch (error) {
    await file?.close().catch(() => {})
    if (owned) await rm(part, { force: true }).catch(() => {})
    throw error
  }
}

async function mp3(ffmpeg, source, target) {
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, ['-nostdin', '-y', '-i', source, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', target], { stdio: 'ignore' })
    child.on('error', reject)
    child.on('exit', code => code === 0 ? resolve() : reject(new Error('音频转换失败，请重试')))
  })
}

export async function download(options, request = fetch, emit = console.log) {
  if (!/^[a-zA-Z0-9-]{1,128}$/.test(options.taskId)) throw new Error('任务编号不正确')
  publicLink(options.url)
  if (!['original', 'mp3'].includes(options.outputFormat)) throw new Error('不支持的下载格式')
  let data
  let media = options.mediaUrl ? { url: publicLink(options.mediaUrl), ext: extensions.has(options.sourceExt) ? options.sourceExt : 'mp4' } : null
  const working = join(options.directory, `${options.taskId}-source`)
  const audio = join(options.directory, `${options.taskId}-audio.mp3`)
  const cleanup = () => Promise.all([working, `${working}.part`, audio].map(path => rm(path, { force: true }).catch(() => {})))
  // Kill the whole process group through Tauri. Also clean on graceful TERM/INT.
  const stop = () => { void cleanup().finally(() => process.exit(130)) }
  process.once('SIGTERM', stop); process.once('SIGINT', stop)
  try {
    let saved
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!media || attempt) { data = await extract(options.url, request); media = selectMedia(data, options) }
      try {
        saved = await saveMedia(media, working, request, percent => emit(`LIGHTVID_PROGRESS:${options.outputFormat === 'mp3' ? Math.floor(percent * .85) : percent}`), sample=>emit(`LIGHTVID_TRANSFER:${JSON.stringify(sample)}`))
        break
      } catch (error) { if (attempt) throw error }
    }
    const imageExt = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[saved.mime]
    let ext = imageExt || media.ext
    let source = working
    if (options.outputFormat === 'mp3') {
      emit('LIGHTVID_PROCESSING')
      await mp3(options.ffmpeg, working, audio); source = audio; ext = 'mp3'
    }
    const title = String(options.title || data?.title || 'LightVid').replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '_').slice(0, 60)
    const target = join(options.directory, `${options.taskId}-${title}${options.imageIndex == null ? '' : `_${options.imageIndex + 1}`}.${ext}`)
    await rename(source, target)
    emit(`LIGHTVID_FILE:${target}`)
    return target
  } finally { process.removeListener('SIGTERM', stop); process.removeListener('SIGINT', stop); await cleanup() }
}

if (process.argv[1] === '--lightvid-web-download') {
  try {
    const options = JSON.parse(process.argv[2])
    if (options.mode === 'extract') console.log(JSON.stringify({ lightvid_web_data: await extract(options.url) }))
    else if (options.mode === 'download') await download(options)
    else throw new Error('不支持的下载操作')
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
