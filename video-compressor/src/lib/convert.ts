import {measureFeature} from './product-analytics'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { CompressInput } from './compress'
import { isTauri } from './env'
import { outputName, type OutputFormat } from './media'

async function convertVideoWork(input: CompressInput, format: OutputFormat, onProgress: (value: number) => void, signal?: AbortSignal) {
  if (!isTauri()) {
    const { convertVideoWasm } = await import('./ffmpeg.wasm')
    const blob = await convertVideoWasm(input.file as File, format, onProgress, signal)
    signal?.throwIfAborted()
    return { output: URL.createObjectURL(blob), size: blob.size, name: outputName(input.name, format) }
  }
  const taskId = crypto.randomUUID()
  const unlisten = await listen<{ task_id: string; progress: number }>('compress-progress', (event) => {
    if (event.payload.task_id === taskId) {if(signal?.aborted)void invoke('repair_cancel',{job:taskId});onProgress(event.payload.progress)}
  })
  const stop=()=>{void invoke('repair_cancel',{job:taskId}).catch(()=>{})};signal?.addEventListener('abort',stop,{once:true})
  try {
    signal?.throwIfAborted()
    const result = await invoke<{ output_path: string; compressed_size: number }>('convert_video', {
      taskId, inputPath: input.file, format,
    })
    signal?.throwIfAborted()
    return { output: result.output_path, size: result.compressed_size, name: outputName(input.name, format) }
  } finally {
    signal?.removeEventListener('abort',stop)
    unlisten()
  }
}


export function convertVideo(input:CompressInput,format:OutputFormat,onProgress:(value:number)=>void,signal?:AbortSignal){return measureFeature('convert',()=>convertVideoWork(input,format,onProgress,signal),signal)}
