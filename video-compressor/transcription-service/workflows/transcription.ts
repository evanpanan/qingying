import { getWritable, sleep } from 'workflow'
import { queued, failure, ApiError, type Snapshot, type Result } from '../server/contracts.js'
import { unseal, seal } from '../server/security.js'
import { recognizeWav } from '../server/recognition.js'
import { captions, prepareAudio, chunkWav, type AudioChunk } from '../server/media.js'

export async function quotaSlot() { 'use workflow'; return true }
async function publish(state: Snapshot) {
  'use step'
  const writer = getWritable<Snapshot>().getWriter()
  try { await writer.write(state) } finally { writer.releaseLock() }
}
async function resolve(encrypted: string) {
  'use step'
  try {
    const { url } = unseal<{url:string}>(encrypted)
    const response = await fetch('https://www.lightvid.app/api/extract', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url}), redirect:'error', signal:AbortSignal.timeout(50_000) })
    const data = await response.json() as any
    if (!response.ok || !data.ok) return { error: failure(data.code || 'MEDIA_UNAVAILABLE') }
    if (data.data?.type === 'images' || data.data?.images?.length && !data.data?.formats?.length) return { error:failure('IMAGE_GALLERY') }
    return { media: seal(data.data) }
  } catch { return { error:failure('TIMEOUT') } }
}
async function originalSubtitles(encrypted: string): Promise<Result | null> {
  'use step'
  const data = unseal<any>(encrypted), language = data.metadata?.language
  if (typeof language !== 'string' || !language) return null
  const tracks = (data.subtitles || []).filter((t:any) => typeof t.language === 'string' && t.language.split('-')[0] === language.split('-')[0] && ['vtt','srt','json3'].includes(t.ext)).sort((a:any,b:any) => Number(a.source !== 'manual') - Number(b.source !== 'manual')).slice(0,2)
  for (const track of tracks) try {
    const segments = await captions(track.url,track.ext), duration = Number(data.metadata?.duration) || null
    if (!segments.length || duration && segments.at(-1)!.end < duration * .9) continue
    return { text:segments.map(s=>s.text).join('\n'),language:track.language,language_source:'subtitle',source:'subtitles',timing:'source',segments,coverage:{status:'unknown',ranges:segments.map(({start,end})=>({start,end})),duration_seconds:duration,basis:'subtitle_cues_only; silence_and_omissions_cannot_be_verified'} }
  } catch { /* No URL/provider error is logged. Fall back to the audio. */ }
  return null
}
async function audio(encrypted: string, maxDuration: number) {
  'use step'
  try {
    const data = unseal<any>(encrypted)
    if (Number(data.metadata?.duration) > maxDuration) throw new ApiError('DURATION_LIMIT')
    const formats = (data.formats || []).filter((f:any)=> typeof f.url === 'string')
    const only = formats.filter((f:any)=>f.audioOnly), choices = only.length ? only : formats
    choices.sort((a:any,b:any)=>(a.filesize || a.filesizeApprox || Infinity)-(b.filesize || b.filesizeApprox || Infinity))
    if (!choices.length) throw new ApiError('NO_USABLE_FORMAT')
    const prepared = await prepareAudio(choices[0].url,maxDuration)
    return { ...prepared, language: typeof data.metadata?.language === 'string' ? data.metadata.language : 'und' }
  } catch(e) { return { error:failure(e instanceof ApiError ? e.code : 'MEDIA_UNAVAILABLE') } }
}
async function recognize(chunk: AudioChunk) {
  'use step'
  let bytes: Buffer
  try { bytes = await chunkWav(chunk) } catch { return { error:failure('MEDIA_UNAVAILABLE') } }
  return recognizeWav(bytes,process.env.LIGHTVID_TRANSCRIPTION_WORKER_KEY || '')
}
// Never replay an external paid request after an ambiguous crash/timeout.
recognize.maxRetries = 0
resolve.maxRetries = 0
audio.maxRetries = 0
originalSubtitles.maxRetries = 0

export async function transcription(encrypted: string, maxDuration: number): Promise<Snapshot> {
  'use workflow'
  let state: Snapshot = {...queued(),status:'processing',stage:'resolving'}
  await publish(state)
  const resolved = await resolve(encrypted)
  if (!resolved.media) { state={...state,status:'failed',error:resolved.error!,stage:'failed'};await publish(state);return state }
  const subtitle = await originalSubtitles(resolved.media)
  if (subtitle) { state={...state,status:'completed',stage:'completed',result:subtitle};await publish(state);return state }
  await publish({...state,stage:'preparing_audio'})
  const prepared = await audio(resolved.media,maxDuration)
  if ('error' in prepared) {state={...state,status:'failed',error:prepared.error!,stage:'failed'};await publish(state);return state}
  const result: Result = {text:'',language:prepared.language,language_source:prepared.language==='und'?'unavailable':'platform',source:'speech_recognition',timing:'none',segments:null,coverage:{status:'partial',ranges:[],duration_seconds:prepared.duration,basis:'decoded_audio_ranges; no_word_timestamps'}}
  state={...state,stage:'recognizing',total_seconds:prepared.duration,result}
  await publish(state)
  for (let index=0;index<prepared.chunks.length;index+=2) {
    const batch=prepared.chunks.slice(index,index+2)
    const answers=await Promise.all(batch.map(async chunk=>{
      let answer=await recognize(chunk)
      for(let attempt=0;answer.error?.code==='SERVICE_BUSY' && attempt<2;attempt++){await sleep('10s');answer=await recognize(chunk)}
      return answer
    }))
    let error: Snapshot['error']=null
    for(let i=0;i<batch.length;i++) {
      if(answers[i].error) {error=answers[i].error!;continue}
      result.text += (result.text && answers[i].text ? '\n' : '') + (answers[i].text || '')
      const {start,end}=batch[i];result.coverage.ranges.push({start,end});state.processed_seconds+=end-start
    }
    state={...state,result:{...result,coverage:{...result.coverage,ranges:[...result.coverage.ranges]}}}
    if(error){state={...state,status:'failed',stage:'failed',error};await publish(state);return state}
    await publish(state)
  }
  result.coverage.status='complete'
  state={...state,status:result.text?'completed':'failed',stage:result.text?'completed':'failed',result,error:result.text?null:failure('NO_SPEECH')}
  await publish(state);return state
}
