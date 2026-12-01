import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm,mkdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {build} from 'vite'

test('queued cancellation cannot kill another job; active and initial-load cancellation release the engine',async()=>{
 const base=resolve('node_modules/.tmp');await mkdir(base,{recursive:true});const dir=await mkdtemp(join(base,'wasm-cancel-'))
 const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window')
 Object.defineProperty(globalThis,'window',{configurable:true,value:{location:{href:'https://lightvid.test/'}}})
 try{
  const mock=`export const state={instances:[],holdLoad:false}; export class FFmpeg {
   constructor(){this.stops=0;state.instances.push(this)}
   load(config,{signal}){if(!state.holdLoad)return Promise.resolve();return new Promise((resolve,reject)=>{this.loadResolve=resolve;signal.addEventListener('abort',()=>reject(signal.reason),{once:true})})}
   terminate(){this.stops++;this.rejectExec?.(Error('terminated'))}
   exec(){return new Promise((resolve,reject)=>{this.rejectExec=reject})}
  }`
  const mockPath=join(dir,'mock.mjs'),utilPath=join(dir,'util.mjs');await writeFile(mockPath,mock);await writeFile(utilPath,'export const fetchFile=async()=>new Uint8Array()');
  const entry=join(dir,'entry.ts');await writeFile(entry,`export {withWasmEngine} from ${JSON.stringify(resolve('src/lib/ffmpeg.wasm.ts'))};export {state} from '@ffmpeg/ffmpeg'`)
  await build({configFile:false,logLevel:'silent',ssr:{noExternal:['@ffmpeg/ffmpeg','@ffmpeg/util']},resolve:{alias:{'@ffmpeg/ffmpeg':mockPath,'@ffmpeg/util':utilPath}},build:{ssr:entry,outDir:join(dir,'out'),copyPublicDir:false,rolldownOptions:{output:{entryFileNames:'entry.mjs'}}}})
  const {withWasmEngine,state}=await import(pathToFileURL(join(dir,'out/entry.mjs')).href)
  const settle=()=>new Promise(resolve=>setTimeout(resolve,0))
  let finish:()=>void=()=>{}
  const active=withWasmEngine(()=>new Promise<void>(resolve=>{finish=resolve}))
  await settle();const queuedAbort=new AbortController(),queued=withWasmEngine(()=>{throw Error('must not run')},queuedAbort.signal)
  const queuedResult=assert.rejects(queued);queuedAbort.abort();await queuedResult;assert.equal(state.instances[0].stops,0);finish();await active;await settle()
  assert.equal(state.instances.length,1)
  const activeAbort=new AbortController(),running=withWasmEngine((ff:any)=>ff.exec(),activeAbort.signal);await settle()
  const activeResult=assert.rejects(running);activeAbort.abort();await activeResult;assert.equal(state.instances[0].stops,1)
  await withWasmEngine(async()=>42);assert.equal(state.instances.length,2)
  // Terminate this instance to test a genuinely cold load next.
  const reset=new AbortController(),resetJob=withWasmEngine((ff:any)=>ff.exec(),reset.signal);await settle();const resetResult=assert.rejects(resetJob);reset.abort();await resetResult
  state.holdLoad=true;const loadAbort=new AbortController(),loading=withWasmEngine(()=>{throw Error('must not run')},loadAbort.signal);await settle()
  const loadResult=assert.rejects(loading);loadAbort.abort();await loadResult;assert.equal(state.instances[2].stops,1)
  state.holdLoad=false;assert.equal(await withWasmEngine(async()=>7),7);assert.equal(state.instances.length,4)
 }finally{
  if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window')
  await rm(dir,{recursive:true,force:true})
 }
})
