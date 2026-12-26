import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { download, extract, publicLink, saveMedia, selectMedia } from '../src-tauri/helpers/web-download.mjs'

test('desktop website fallback preserves the selected media without parsing the post again', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lightvid-download-test-'))
  try {
    const calls: string[] = []
    const path = await download({ url:'https://x.com/user/status/123', taskId:'test-selected', directory,
      outputFormat:'original', mediaUrl:'https://video.twimg.com/selected.mp4', sourceExt:'mp4', title:'视频下载' },
    async (url: string) => { calls.push(url); return new Response('complete-video', { headers:{ 'Content-Type':'video/mp4', 'Content-Length':'14' } }) }, () => {})
    assert.equal(await readFile(path, 'utf8'), 'complete-video')
    assert.equal(calls.length, 1)
    assert.equal(new URL(calls[0]).origin, 'https://www.lightvid.app')
    assert.equal(new URL(calls[0]).searchParams.get('url'), 'https://video.twimg.com/selected.mp4')
    assert.match(path, /视频下载\.mp4$/)
    assert.deepEqual(await readdir(directory), [basename(path)])
  } finally { await rm(directory, { recursive:true, force:true }) }
})

test('expired media refreshes once through the same website parser and keeps image selection', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lightvid-download-test-'))
  try {
    const calls: string[] = []
    const path = await download({ url:'https://www.douyin.com/note/123', taskId:'test-refresh', directory,
      outputFormat:'original', mediaUrl:'https://media.example.com/expired.jpg', sourceExt:'jpg', imageIndex:1, title:'../photo' },
    async (url: string, init: RequestInit) => {
      calls.push(url)
      if (calls.length === 1) return new Response('{}', {status:403})
      if (url.endsWith('/api/extract')) {
        assert.equal(JSON.parse(init.body as string).url, 'https://www.douyin.com/note/123')
        return Response.json({ok:true,data:{type:'image',images:[{url:'https://media.example.com/one.jpg'},{url:'https://media.example.com/two.webp'}]}})
      }
      assert.equal(new URL(url).searchParams.get('url'), 'https://media.example.com/two.webp')
      return new Response('image', {headers:{'Content-Type':'image/webp','Content-Length':'5'}})
    }, () => {})
    assert.equal(calls.length,3)
    assert.equal(await readFile(path,'utf8'),'image')
    assert.match(path, /_2\.webp$/)
    assert.equal(dirname(path), directory)
  } finally { await rm(directory, {recursive:true,force:true}) }
})

test('reject truncated/error documents and leave no partial or finished file', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lightvid-download-test-'))
  try {
    for (const response of [
      new Response('part',{headers:{'Content-Length':'100','Content-Type':'video/mp4'}}),
      new Response('<html>blocked</html>',{headers:{'Content-Type':'text/html'}}),
      new Response('error',{status:503}),
    ]) {
      await assert.rejects(saveMedia({url:'https://media.example.com/file.mp4'},join(directory,'video.mp4'),async()=>response))
      assert.deepEqual(await readdir(directory),[])
    }
  } finally { await rm(directory,{recursive:true,force:true}) }
})

test('fallback never fetches arbitrary origins or exposes IP/private/local entry links', async () => {
  for (const url of ['http://x.com/a','https://127.0.0.1/a','https://machine.local/a','https://user:pass@x.com/a','https://x.com:8443/a']) assert.throws(()=>publicLink(url))
  await assert.rejects(extract('https://x.com/user/status/1',async(url:string)=> {
    assert.equal(url,'https://www.lightvid.app/api/extract')
    return Response.json({ok:false,error:'not available'},{status:400})
  }),/not available/)
  assert.throws(()=>selectMedia({type:'audio',formats:[{id:'audio',url:'https://media.example.com/a.m4a',ext:'m4a',audioOnly:true}]},{expectedType:'video',outputFormat:'original'}),/合并音画/)
  assert.equal(selectMedia({type:'video',formats:[{id:'a',url:'https://media.example.com/a.mp4',ext:'mp4'},{id:'b',url:'https://media.example.com/b.webm',ext:'webm'}]},{formatId:'b'}).ext,'webm')
})

test('range retry discards interrupted bytes and rejects a changed file identity', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lightvid-download-test-'))
  try {
    let calls = 0
    await saveMedia({url:'https://media.example.com/video.mp4'}, join(directory,'good.mp4'), async (_url:string, init:RequestInit) => {
      assert.equal(new Headers(init.headers).get('Range'),'bytes=0-1048575')
      if (!calls++) return new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array([1,2]));controller.error(new Error('disconnected'))}}),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-3/4',ETag:'"same"'}})
      return new Response('good',{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-3/4',ETag:'"same"'}})
    })
    assert.equal(calls,2)
    assert.equal(await readFile(join(directory,'good.mp4'),'utf8'),'good')
    calls=0
    await assert.rejects(saveMedia({url:'https://media.example.com/video.mp4'},join(directory,'bad.mp4'),async()=> {
      const start=calls++*4
      return new Response('part',{status:206,headers:{'Content-Type':'video/mp4','Content-Range':`bytes ${start}-${start+3}/8`,ETag:`"v${calls}"`}})
    }),/发生变化/)
    assert.deepEqual(await readdir(directory),['good.mp4'])
  } finally { await rm(directory,{recursive:true,force:true}) }
})

test('graceful desktop cancellation removes temporary files without retrying', {timeout: 15000}, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'lightvid-download-stop-'))
  const helper = new URL('../src-tauri/helpers/web-download.mjs', import.meta.url).href
  const script = `import {download} from ${JSON.stringify(helper)};
    setInterval(()=>{},1000);
    if (process.platform === 'win32') process.once('message', () => process.emit('SIGTERM'));
    await download(${JSON.stringify({url:'https://x.com/user/status/1',taskId:'cancelled',directory,mediaUrl:'https://media.example.com/a.mp4',sourceExt:'mp4',outputFormat:'original'})},async()=>new Response(new ReadableStream({start(c){c.enqueue(new Uint8Array([1,2]));console.log('READY')}})),()=>{});`
  const child=spawn(process.execPath,['--input-type=module','-e',script],{stdio:['ignore','pipe','pipe','ipc']})
  try {
    await once(child.stdout,'data')
    const exited=once(child,'exit')
    // Windows child.kill() forcibly terminates the child without running JS handlers.
    // Ask the live child to dispatch the same event after it created the partial file.
    assert.deepEqual(await readdir(directory), ['cancelled-source.part'])
    if (process.platform === 'win32') child.send('stop')
    else child.kill('SIGTERM')
    const [code]=await exited
    assert.equal(code,130)
    assert.deepEqual(await readdir(directory),[])
  } finally { child.kill('SIGKILL'); await rm(directory,{recursive:true,force:true}) }
})
