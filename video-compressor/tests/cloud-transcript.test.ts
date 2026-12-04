import assert from 'node:assert/strict'
import test from 'node:test'
import { cloudTranscript, pcmWav, speechChunks } from '../src/lib/cloud-transcript'
import { wavDuration } from '../server/deepseek-asr'
import { parseSubtitle, existingTranscript } from '../src/lib/transcript-subtitles'

test('PCM is 16 kHz mono WAV, chunks remain bounded and results keep source order', async () => {
  assert.equal(wavDuration(pcmWav(new Float32Array(16000))), 1)
  let active = 0, peak = 0, calls = 0
  const durations: number[] = [], drafts: string[] = []
  const request: typeof fetch = async (_url, options) => {
    const index = calls++; active++; peak = Math.max(peak, active)
    durations.push(wavDuration(new Uint8Array(await (options!.body as Blob).arrayBuffer())))
    await new Promise(resolve => setTimeout(resolve, index === 0 ? 15 : 1))
    active--; return Response.json({ok:true,text:`part ${index}`})
  }
  const result = await cloudTranscript(new Float32Array(181 * 16000), new AbortController().signal, (_done, _total, text) => drafts.push(text), request)
  assert.equal(peak, 2); assert.deepEqual(durations, [90,90,1])
  assert.deepEqual(result, {text:'part 0\npart 1\npart 2',rows:[],srt:'',timing:'none'})
  assert(drafts.every(text => !text || text.startsWith('part 0')))
})

test('recognition errors are not blindly retried or reported as completed', async () => {
  let calls = 0
  await assert.rejects(cloudTranscript(new Float32Array(16000), new AbortController().signal, () => {}, async () => { calls++; return Response.json({ok:false,code:'SERVICE_BUSY'},{status:429}) }), /繁忙/)
  assert.equal(calls, 1)
  const cancelled = new AbortController(); cancelled.abort()
  await assert.rejects(cloudTranscript(new Float32Array(16000),cancelled.signal,()=>{},async()=>{throw Error('must not request')}))
})

test('chunk boundaries prefer silence without dropping or repeating samples', () => {
  const samples = new Float32Array(181 * 16000).fill(.2)
  samples.fill(0, 85 * 16000, 87 * 16000)
  const chunks = speechChunks(samples)
  assert(chunks[0].length >= 85 * 16000 && chunks[0].length <= 87 * 16000)
  assert.equal(chunks.reduce((sum, part) => sum + part.length, 0), samples.length)
  assert(chunks.every(part => part.length <= 90 * 16000))
})

test('subtitle timestamps are retained and translated/unknown language is not guessed', async () => {
  const result = parseSubtitle('WEBVTT\n\n00:00:01.000 --> 00:00:02.500\n你好 &amp; hello\n', 'vtt')!
  assert.deepEqual(result.rows, [{start:1,end:2.5,text:'你好 & hello'}])
  assert(result.srt.includes('00:00:01,000'))
  assert.equal(parseSubtitle('video description only','vtt'),null)
  assert.equal(await existingTranscript({platformName:'test',type:'video',subtitles:[{url:'https://example.com/en.vtt',language:'en',ext:'vtt'}]},'auto',new AbortController().signal),null)
})
