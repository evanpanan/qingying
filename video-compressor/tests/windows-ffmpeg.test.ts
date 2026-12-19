import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises'
import {readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {downloadVerified} from '../scripts/download-windows-ffmpeg.mjs'
const bytes=Buffer.from('owned ZIP fixture bytes')
const pin={version:'9.1',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),urls:['https://primary.example/fixed.zip','https://mirror.example/fixed.zip']}
async function fixture(run:(file:string)=>Promise<void>){const dir=await mkdtemp(join(tmpdir(),'lightvid-win-download-'));try{await run(join(dir,'ffmpeg.zip'))}finally{await rm(dir,{recursive:true,force:true})}}
const silent={sleep:async()=>{},log:()=>{}}

test('transient 503 retries are bounded and back off before accepting verified bytes',async()=>fixture(async file=>{
 let calls=0;const waits:number[]=[]
 await downloadVerified(pin,file,{...silent,sleep:async(ms:number)=>{waits.push(ms)},fetcher:async()=>++calls<3?new Response('unavailable',{status:503}):new Response(bytes)})
 assert.equal(calls,3);assert.deepEqual(waits,[2000,4000]);assert.deepEqual(await readFile(file),bytes)
}))

test('an exhausted primary falls back to the same pinned archive; all offline stops after six requests',async()=>fixture(async file=>{
 const sources:string[]=[]
 await downloadVerified(pin,file,{...silent,fetcher:async(url:string)=>{sources.push(url);return url===pin.urls[0]?new Response('',{status:503}):new Response(bytes)}})
 assert.deepEqual(sources,[pin.urls[0],pin.urls[0],pin.urls[0],pin.urls[1]])
 let calls=0
 await assert.rejects(downloadVerified(pin,file,{...silent,fetcher:async()=>{calls++;throw new TypeError('offline')}}),/both pinned sources exhausted/)
 assert.equal(calls,6);assert.deepEqual(await readFile(file),bytes,'failed attempts do not replace the last verified file')
 assert.deepEqual(await readdir(join(file,'..')),['ffmpeg.zip'])
}))

test('404, HTML/corrupt and oversized bodies never become accepted archives',async()=>fixture(async file=>{
 for(const bad of [()=>new Response('',{status:404}),()=>new Response(Buffer.alloc(bytes.length,60)),()=>new Response(Buffer.alloc(bytes.length+1))]){
  const sources:string[]=[]
  await downloadVerified(pin,file,{...silent,fetcher:async(url:string)=>{sources.push(url);return url===pin.urls[0]?bad():new Response(bytes)}})
  assert.deepEqual(sources,pin.urls,'permanent or integrity errors move to the mirror without repeating bad content')
  assert.deepEqual(await readFile(file),bytes)
 }
}))

test('a truncated stream is removed before retry and mirror recovery',async()=>fixture(async file=>{
 let calls=0
 await downloadVerified(pin,file,{...silent,fetcher:async(url:string)=>{calls++;return url===pin.urls[1]?new Response(bytes):new Response(new ReadableStream({start(c){c.enqueue(bytes.subarray(0,4));c.error(Error('connection closed'))}}))}})
 assert.equal(calls,4);assert.deepEqual(await readFile(file),bytes);assert.deepEqual(await readdir(join(file,'..')),['ffmpeg.zip'])
}))

test('a wrong checksum on both sources fails closed and removes partial files',async()=>fixture(async file=>{
 await assert.rejects(downloadVerified({...pin,sha256:'0'.repeat(64)},file,{...silent,fetcher:async()=>new Response(bytes)}),/no archive accepted/)
 assert.deepEqual(await readdir(join(file,'..')),[])
}))

test('per-attempt timeout also limits a nonresponsive request',async()=>fixture(async file=>{
 let calls=0
 await assert.rejects(downloadVerified(pin,file,{...silent,timeoutMs:5,fetcher:async(_url:string,{signal}:{signal:AbortSignal})=>{calls++;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>resolve(new Response(bytes)),100);signal.addEventListener('abort',()=>{clearTimeout(timer);reject(signal.reason)},{once:true})})}}),/both pinned sources exhausted/)
 assert.equal(calls,6)
}))

test('the production lock and Windows workflow require verified bytes before extraction or execution',()=>{
 const lock=JSON.parse(readFileSync(new URL('../scripts/windows-ffmpeg.lock.json',import.meta.url),'utf8'))
 assert.equal(lock.version,'9.1');assert.match(lock.sha256,/^[a-f0-9]{64}$/);assert.equal(lock.size,119467219)
 assert.deepEqual(lock.urls,[`https://github.com/GyanD/codexffmpeg/releases/download/${lock.version}/${lock.file}`,`https://www.gyan.dev/ffmpeg/builds/packages/${lock.file}`])
 assert(!lock.urls.some((url:string)=>/latest|ffmpeg-release-/.test(url)))
 const workflow=readFileSync(new URL('../../.github/workflows/desktop-windows.yml',import.meta.url),'utf8')
 assert(workflow.indexOf('Verified FFmpeg download failed')<workflow.indexOf('Expand-Archive'))
 assert(workflow.indexOf('Unexpected FFmpeg version')<workflow.indexOf('Copy-Item $engines'))
 assert(workflow.includes('contents: read'));assert(!/gh release|contents: write|desktop-macos/.test(workflow))
})
