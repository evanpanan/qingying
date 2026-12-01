import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile } from '@ffmpeg/util'
import type { CompressionSettings } from '../types'
import { QUALITY_OPTIONS, RESOLUTION_OPTIONS } from './constants'
import { FORMATS, type OutputFormat } from './media'

// Same-origin single-threaded core; no COOP/COEP or external CDN is required.
const FFMPEG_CORE_URL = '/ffmpeg-core'

let ffmpegInstance: FFmpeg | null = null
let isLoading = false
let jobQueue: Promise<unknown> = Promise.resolve()

// The caller may stop waiting immediately; the internal queue still owns engine cleanup.
function cancellableJob<T>(job:Promise<T>,signal?:AbortSignal):Promise<T>{
 if(!signal)return job
 return new Promise((resolve,reject)=>{
  const stop=()=>{signal.removeEventListener('abort',stop);reject(signal.reason??new DOMException('Stopped','AbortError'))}
  signal.addEventListener('abort',stop,{once:true})
  job.then(value=>{signal.removeEventListener('abort',stop);resolve(value)},error=>{signal.removeEventListener('abort',stop);reject(error)})
  if(signal.aborted)stop()
 })
}

/**
 * Lazily load the FFmpeg.wasm instance.
 */
async function getFfmpeg(signal?:AbortSignal): Promise<FFmpeg> {
  if (ffmpegInstance) return ffmpegInstance
  if (isLoading) {
    // Wait for the ongoing load.
    while (isLoading) {
      signal?.throwIfAborted()
      await new Promise((r) => setTimeout(r, 100))
    }
    if (ffmpegInstance) return ffmpegInstance
  }

  signal?.throwIfAborted()
  isLoading = true
  try {
    const ffmpeg = new FFmpeg()

    const baseURL = new URL(FFMPEG_CORE_URL + '/', window.location.href).href
    const controller = new AbortController()
    const cancelLoad=()=>controller.abort();signal?.addEventListener('abort',cancelLoad,{once:true})
    const timer = setTimeout(() => controller.abort(new Error('视频处理内核加载超时，请刷新页面后重试')), 45000)
    try {
      await ffmpeg.load({
        classWorkerURL: '/ffmpeg-worker/worker.js',
        coreURL: `${baseURL}ffmpeg-core.js`,
        wasmURL: `${baseURL}ffmpeg-core.wasm`,
      }, { signal: controller.signal })
    } catch (error) {
      ffmpeg.terminate()
      throw error
    } finally { clearTimeout(timer);signal?.removeEventListener('abort',cancelLoad) }


    ffmpegInstance = ffmpeg
    return ffmpeg
  } finally {
    isLoading = false
  }
}

/**
 * Get the CRF value for a quality preset.
 */
function getCrf(quality: CompressionSettings['quality']): number {
  return QUALITY_OPTIONS.find((q) => q.id === quality)?.crf ?? 26
}

/**
 * Get the scale filter for a resolution preset.
 */
function getScaleFilter(resolution: CompressionSettings['resolution']): string | null {
  const opt = RESOLUTION_OPTIONS.find((r) => r.id === resolution)
  if (!opt || !opt.width) return null
  // -2 keeps aspect ratio
  return `scale=${opt.width}:-2`
}

/**
 * Compress a video in the browser using FFmpeg.wasm.
 *
 * @param file The input File object.
 * @param settings Compression settings.
 * @param onProgress Progress callback (0-100).
 * @returns Object with the compressed Blob.
 */
export async function compressVideoWasm(
  file: File,
  settings: CompressionSettings,
  onProgress: (progress: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; originalSize: number; compressedSize: number }> {
  const args: string[] = [
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    String(getCrf(settings.quality)),
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
  ]

  const scale = getScaleFilter(settings.resolution)
  if (scale) {
    args.push('-vf', scale)
  }

  const blob = await runWasmJob(file, 'mp4', args, onProgress, signal)
  return { blob, originalSize: file.size, compressedSize: blob.size }
}

export function convertVideoWasm(file: File, format: OutputFormat, onProgress: (value: number) => void, signal?: AbortSignal) {
  const option = FORMATS.find((item) => item.id === format)!
  return runWasmJob(file, format, option.args, onProgress, signal)
}

function runWasmJob(file: File, format: OutputFormat, args: string[], onProgress: (value: number) => void, signal?: AbortSignal): Promise<Blob> {
  // 一个引擎只执行一个任务，防止切换工具后同时覆盖虚拟文件。
  const job = jobQueue.then(() => executeJob(file, format, args, onProgress, signal))
  jobQueue = job.catch(() => undefined)
  return cancellableJob(job,signal)
}

async function executeJob(file: File, format: OutputFormat, args: string[], onProgress: (value: number) => void, signal?: AbortSignal) {
  if (file.size > 500 * 1024 * 1024) throw new Error('超过 500 MB 的文件请使用桌面版处理')
  signal?.throwIfAborted()
  onProgress(0)
  const ffmpeg = await getFfmpeg(signal)
  signal?.throwIfAborted()
  const stop=()=>{ffmpeg.terminate();if(ffmpegInstance===ffmpeg)ffmpegInstance=null}
  signal?.addEventListener('abort',stop,{once:true})
  const inputName = `input.${file.name.split('.').pop()?.replace(/[^a-z0-9]/gi, '') || 'mp4'}`
  const outputName = `output.${format}`
  let durationSec = 0
  const onLog = ({ message }: { message: string }) => {
    const durMatch = message.match(/Duration:\s*(\d+):(\d+):(\d+\.?\d*)/)
    if (durMatch) {
      const h = parseInt(durMatch[1], 10)
      const m = parseInt(durMatch[2], 10)
      const s = parseFloat(durMatch[3])
      durationSec = h * 3600 + m * 60 + s
      return
    }

    if (durationSec > 0) {
      const timeMatch = message.match(/time=(\d+):(\d+):(\d+\.?\d*)/)
      if (timeMatch) {
        const h = parseInt(timeMatch[1], 10)
        const m = parseInt(timeMatch[2], 10)
        const s = parseFloat(timeMatch[3])
        const currentSec = h * 3600 + m * 60 + s
        const pct = Math.min(99, Math.round((currentSec / durationSec) * 100))
        onProgress(pct)
      }
    }
  }

  ffmpeg.on('log', onLog)
  try {
    await ffmpeg.writeFile(inputName, await fetchFile(file))
    const code = await ffmpeg.exec(['-y', '-i', inputName, ...args, outputName])
    if (code !== 0) throw new Error('转换失败，请检查源文件是否可播放，提取音频时请确认文件含音轨')
    signal?.throwIfAborted()
    const data = await ffmpeg.readFile(outputName)
    if (!(data instanceof Uint8Array) || !data.byteLength) throw new Error('输出文件为空')
    const buffer = new ArrayBuffer(data.byteLength)
    new Uint8Array(buffer).set(data)
    const blob = new Blob([buffer], { type: FORMATS.find((item) => item.id === format)!.mime })
    onProgress(100)
    return blob
  } finally {
    signal?.removeEventListener('abort',stop)
    ffmpeg.off('log', onLog)
    await Promise.all([ffmpeg.deleteFile(inputName).catch(() => undefined), ffmpeg.deleteFile(outputName).catch(() => undefined)])
  }
}


/** Serialize advanced frame jobs with conversion/compression on the same engine. */
export function withWasmEngine<T>(task: (ffmpeg: FFmpeg) => Promise<T>, signal?:AbortSignal): Promise<T> {
  const job = jobQueue.then(async () => {
    signal?.throwIfAborted()
    const ffmpeg=await getFfmpeg(signal)
    signal?.throwIfAborted()
    const stop=()=>{ffmpeg.terminate();if(ffmpegInstance===ffmpeg)ffmpegInstance=null}
    signal?.addEventListener('abort',stop,{once:true})
    try{const result=await task(ffmpeg);signal?.throwIfAborted();return result}
    finally{signal?.removeEventListener('abort',stop)}
  })
  jobQueue = job.catch(() => undefined)
  return cancellableJob(job,signal)
}
export function repairVideoWasm(file: File, args: string[], onProgress: (value: number) => void, signal?: AbortSignal) {
  return runWasmJob(file, 'mp4', args, onProgress, signal).catch((error: unknown) => {
    if (error instanceof Error && error.message.startsWith('转换失败')) throw new Error('修补失败，请检查选区是否覆盖在画面内；不兼容的格式可先转换为 MP4')
    throw error
  })
}
