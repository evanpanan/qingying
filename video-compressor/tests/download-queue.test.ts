import assert from 'node:assert/strict'
import test from 'node:test'
import { DownloadQueue, DOWNLOAD_CONCURRENCY, type DownloadInput, type DownloadJob } from '../src/lib/download-queue.ts'

const input = (name: string, native = false): DownloadInput => ({
  title: name, sourceUrl: `https://example.com/${name}`, mediaUrl: `https://media.example/${name}.webm`,
  type: 'video', ext: 'webm', native,
})
const settle = () => new Promise<void>(resolve => setImmediate(resolve))
function harness() {
  const pending = new Map<string, { resolve: (output: string) => void; reject: (error: Error) => void; progress: (value: number) => void; signal: AbortSignal }>()
  const started: DownloadJob[] = [], completed: DownloadJob[] = []
  const queue = new DownloadQueue({
    execute: (job, signal, progress) => {
      started.push(job)
      return new Promise<string>((resolve, reject) => pending.set(job.id, { resolve, reject, progress, signal }))
    },
    onCompleted: job => { completed.push(job) },
  })
  return { queue, pending, started, completed }
}

test('同一作品不同清晰度独立排队，省略与显式原格式仍能去重',()=>{
 const {queue}=harness();const original=input('quality',true)
 const first=queue.enqueue({...original,formatId:'720'})
 assert.notEqual(queue.enqueue({...original,formatId:'1080'}),first)
 assert.equal(queue.enqueue({...original,formatId:'720',outputFormat:'original'}),first)
})

test('多个下载并行且上限为2，进度与原始标题链接保持独立，后续自动排队', async () => {
  const { queue, pending, started, completed } = harness()
  assert.equal(DOWNLOAD_CONCURRENCY, 2)
  const firstInput = input('first')
  const first = queue.enqueue(firstInput), second = queue.enqueue(input('second')), third = queue.enqueue(input('third'))
  assert.equal(queue.enqueue(firstInput), first)
  firstInput.title = 'changed'
  firstInput.sourceUrl = 'https://example.com/changed'
  assert.equal(started.length, 2)
  assert.equal(queue.getSnapshot().find(job => job.id === third)?.status, 'queued')
  pending.get(first)!.progress(18)
  pending.get(second)!.progress(72)
  assert.equal(queue.getSnapshot().find(job => job.id === first)?.progress, 18)
  assert.equal(queue.getSnapshot().find(job => job.id === second)?.progress, 72)
  pending.get(second)!.resolve('second.webm')
  await settle()
  assert.equal(started.length, 3)
  assert.equal(queue.getSnapshot().find(job => job.id === third)?.status, 'downloading')
  pending.get(first)!.resolve('first.webm')
  pending.get(third)!.resolve('third.webm')
  await settle()
  assert.equal(completed.length, 3)
  assert.equal(completed.find(job => job.id === first)?.input.title, 'first')
  assert.equal(completed.find(job => job.id === first)?.input.sourceUrl, 'https://example.com/first')
  assert(queue.getSnapshot().every(job => job.status === 'done' && job.progress === 100))
})

test('失败只影响自身，重试保留快照且成功回调只触发一次', async () => {
  const { queue, pending, completed } = harness()
  const first = queue.enqueue(input('failure')), second = queue.enqueue(input('success'))
  pending.get(first)!.reject(new Error('connection failed'))
  pending.get(second)!.resolve('success.webm')
  await settle()
  assert.equal(queue.getSnapshot().find(job => job.id === first)?.status, 'error')
  assert.equal(completed.length, 1)
  queue.retry(first)
  pending.get(first)!.resolve('recovered.webm')
  await settle()
  queue.retry(first)
  assert.equal(completed.length, 2)
  assert.equal(completed[1].input.title, 'failure')
  queue.clearFinished()
  assert.equal(queue.getSnapshot().length, 0)
})

test('取消中的重试等待释放，旧下载不能计成功或覆盖新任务', async () => {
  const { queue, pending, started, completed } = harness()
  const first = queue.enqueue(input('cancel-active')), second = queue.enqueue(input('continue')), third = queue.enqueue(input('cancel-waiting'))
  queue.cancel(third)
  queue.cancel(first)
  queue.retry(first)
  assert.equal(started.length,2)
  assert(pending.get(first)!.signal.aborted)
  pending.get(first)!.resolve('must-not-count.webm')
  pending.get(second)!.resolve('continue.webm')
  await settle()
  assert.equal(started.length, 3)
  assert.equal(completed.length, 1)
  assert.equal(queue.getSnapshot().find(job => job.id === first)?.status, 'downloading')
  assert.equal(pending.get(first)!.signal.aborted,false)
  pending.get(first)!.resolve('retry.webm')
  await settle()
  assert.equal(completed.length, 2)
})

test('原生任务 ID 独立，运行中和排队任务均能通知取消', async () => {
  const { queue, pending, started, completed } = harness()
  const first = queue.enqueue(input('native-one', true)), second = queue.enqueue(input('native-two', true)), third = queue.enqueue(input('native-waiting', true))
  assert.notEqual(first, second)
  queue.cancel(first)
  queue.cancel(third)
  assert(pending.get(first)!.signal.aborted)
  assert.equal(queue.getSnapshot().find(job => job.id === first)?.status, 'cancelled')
  pending.get(first)!.resolve('/Downloads/native-one.webm')
  pending.get(second)!.resolve('/Downloads/native-two.webm')
  await settle()
  assert.equal(started.length, 2)
  assert.equal(completed.length, 1)
})


test('用时按任务记录解析、排队与传输，重试仅计本轮且取消后冻结', async () => {
  let now = 1000
  const pending = new Map<string, {resolve: (value: string) => void; reject: (error: Error) => void}>()
  const completed: DownloadJob[] = []
  const queue = new DownloadQueue({
    now: () => now,
    execute: job => new Promise((resolve, reject) => pending.set(job.id, {resolve, reject})),
    onCompleted: job => { completed.push(job) },
  })
  const first = queue.enqueue({...input('timed-first'), parseMs: 300})
  const second = queue.enqueue(input('timed-second'))
  const third = queue.enqueue({...input('timed-third'), parseMs: 500})
  now = 2500
  pending.get(first)!.resolve('first.mp4')
  await settle()
  assert.deepEqual(completed[0].timing, {parseMs: 300, queueMs: 0, downloadMs: 1500, totalMs: 1800})
  now = 3100
  pending.get(third)!.reject(new Error('failed'))
  await settle()
  assert.deepEqual(queue.getSnapshot().find(j => j.id === third)!.timing, {parseMs: 500, queueMs: 1500, downloadMs: 600, totalMs: 2600})
  now = 9000 // User waiting before retry must not inflate transfer time.
  queue.retry(third)
  now = 9800
  pending.get(third)!.resolve('third.mp4')
  await settle()
  assert.deepEqual(completed[1].timing, {parseMs: 500, queueMs: 0, downloadMs: 800, totalMs: 1300})
  now = 10000
  queue.cancel(second)
  const stopped = queue.getSnapshot().find(j => j.id === second)!.timing
  now = 20000
  pending.get(second)!.resolve('ignored.mp4')
  await settle()
  assert.deepEqual(queue.getSnapshot().find(j => j.id === second)!.timing, stopped)
  assert.equal(completed.length, 2)
})

test('同一作品的视频和 MP3 独立排队，重复 MP3 复用任务', () => {
  const {queue} = harness()
  const source = input('same')
  const original = queue.enqueue({...source, outputFormat:'original'})
  const mp3 = queue.enqueue({...source, type:'audio', ext:'mp3', outputFormat:'mp3'})
  assert.notEqual(original, mp3)
  assert.equal(queue.enqueue({...source,type:'audio',ext:'mp3',outputFormat:'mp3'}),mp3)
  assert.equal(queue.getSnapshot().length,2)
})

test('停止后立即重试会等待旧传输释放，不丢失重试请求也不同时启动两个',async()=>{
 const {queue,pending,started}=harness()
 const id=queue.enqueue(input('cancel-retry'))
 const old=pending.get(id)!
 queue.cancel(id);queue.retry(id)
 assert.equal(started.length,1)
 old.reject(Error('stopped'))
 await settle()
 assert.equal(started.length,2)
 assert.equal(queue.getSnapshot()[0].status,'downloading')
 pending.get(id)!.resolve('complete.mp4');await settle()
 assert.equal(queue.getSnapshot()[0].status,'done')
})
