import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {mkdtemp,readFile,writeFile,stat,rm,mkdir,symlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {ensureModel,removeModel,models,modelStatus,selectModels} from '../desktop-ai/voice-cache.mjs'
import {voiceRequest} from '../desktop-ai/voice.mjs'
import {languageKey,voicePack} from '../src/lib/local-voice'

const file=(path:string,body:string)=>({path,size:body.length,sha256:createHash('sha256').update(body).digest('hex')})
const catalog=Object.fromEntries(['clone','design'].map(k=>[k,{url:'https://test.invalid/'+k+'/',files:[file('config.json',k),file('speech_tokenizer/data','shared')]}]))
async function fixture(t:import('node:test').TestContext){
 const root=await mkdtemp(join(tmpdir(),'lv-voice-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 return root
}
const calls=()=>{
 const log:string[]=[]
 const fetcher=async(url:string)=>{
  log.push(url)
  return new Response(url.endsWith('data')?'shared':url.split('/').at(-2))
 }
 return {fetcher,log,catalog}
}
test('first use, offline reuse, shared storage, removal and on-demand reinstall',async t=>{
 const root=await fixture(t),options=calls()
 assert.equal((await modelStatus(root,catalog)).clone.remaining,11)
 await ensureModel(root,'clone',undefined,options)
 assert.equal(options.log.length,2)
 await ensureModel(root,'clone',undefined,options)
 assert.equal(options.log.length,2)
 assert.equal((await modelStatus(root,catalog)).design.remaining,6)
 await ensureModel(root,'design',undefined,options)
 assert.equal(options.log.length,3)
 assert.equal((await modelStatus(root,catalog)).clone.shared,6)
 await writeFile(join(root,'user-sample'),'keep me')
 await removeModel(root,'clone')
 await ensureModel(root,'design',undefined,options)
 assert.equal(options.log.length,3)
 await ensureModel(root,'clone',undefined,options)
 assert.equal(options.log.length,4)
 assert.equal(await readFile(join(root,'user-sample'),'utf8'),'keep me')
})
test('interrupted prefix resumes and a corrupt same-length model is replaced',async t=>{
 const root=await fixture(t),options=calls(),folder=join(root,'clone')
 await mkdir(folder);await writeFile(join(folder,'config.json.part'),'cl')
 await ensureModel(root,'clone',undefined,{catalog,fetcher:async(url:string,init:RequestInit)=>{
  if(url.endsWith('data'))return options.fetcher(url)
  assert.equal(new Headers(init.headers).get('range'),'bytes=2-')
  return new Response('one',{status:206,headers:{'content-range':'bytes 2-4/5'}})
 }})
 await writeFile(join(folder,'config.json'),'wrong')
 await ensureModel(root,'clone',undefined,options)
 assert.equal(await readFile(join(folder,'config.json'),'utf8'),'clone')
})
test('offline and untrusted responses fail closed with bounded retries',async t=>{
 const root=await fixture(t)
 let n=0
 await assert.rejects(ensureModel(root,'clone',undefined,{catalog,fetcher:async()=>{n++;return new Response('wrong')}}),/校验/)
 assert.equal(n,3)
 await assert.rejects(stat(join(root,'clone/config.json')))
 await assert.rejects(removeModel(root,'../samples'))
 await assert.rejects(ensureModel(root,'__proto__'))
 await symlink(join(root,'outside'),join(root,'clone/config.json.part'))
 await assert.rejects(ensureModel(root,'clone',undefined,calls()))
})
test('no voice copy without consent, no sample deletion through paths',async t=>{
 const root=await fixture(t)
 const spec={voiceRoot:root,output:join(root,'out.wav'),voice:'original',text:'hello'}
 await assert.rejects(voiceRequest({...spec,action:'generate'}),/授权/)
 await assert.rejects(voiceRequest({...spec,action:'forget',voice:'saved-../../..'}))
 await assert.rejects(voiceRequest({...spec,action:'generate',text:'a'.repeat(301)}))
})
test('voice variants cannot share a rendered video and manifests pin each file',()=>{
 assert.equal(new Set(['original','af_heart','warm','saved-1'].map(languageKey)).size,4)
 assert.equal(voicePack('saved-1'),'clone')
 assert.equal(voicePack('warm'),'design')
 for(const m of [models.clone,models.design]){
  assert.match(m.url,/^https:\/\/huggingface\.co\/mlx-community\/Qwen3-TTS-.*\/resolve\/[0-9a-f]{40}\/$/)
  for(const f of m.files){
   assert.match(f.sha256,/^[0-9a-f]{64}$/)
   assert(f.size>0&&!f.path.includes('..'))
  }
 }
})

test('upgrade is resumable and never runs an incomplete or corrupt fallback',async t=>{
 const root=await fixture(t)
 const legacy={url:'https://test.invalid/',files:[file('config.json','old'),file('model.safetensors','old-weights')]}
 const clone={url:legacy.url,files:[file('config.json','new'),file('model.safetensors','new-hq-weights')]}
 const catalog={clone,design:{files:[]}}
 const folder=join(root,'clone')
 await mkdir(folder)
 await writeFile(join(folder,'model.safetensors'),'old-weights')
 await writeFile(join(folder,'config.json'),'old')
 const offline={catalog,legacy,fetcher:async(url:string)=>{
  if(url.endsWith('config.json'))return new Response('new')
  throw Error('offline')
 }}
 assert.equal(await ensureModel(root,'clone',undefined,offline),folder)
 assert.equal(await readFile(join(folder,'config.json'),'utf8'),'old')
 assert.equal(await readFile(join(folder,'model.safetensors'),'utf8'),'old-weights')
 await writeFile(join(folder,'config.json'),'bad')
 await assert.rejects(ensureModel(root,'clone',undefined,offline),/校验/)
 await ensureModel(root,'clone',undefined,{catalog,legacy,fetcher:async(url:string)=>{
  assert(url.endsWith('model.safetensors'))
  return new Response('new-hq-weights')
 }})
 assert.equal(await readFile(join(folder,'config.json'),'utf8'),'new')
 assert.equal((await modelStatus(root,catalog)).clone.remaining,0)
})

test('automatic model selection leaves voice design unchanged',()=>{
 const light=selectModels(8*1024**3),high=selectModels(16*1024**3)
 assert.match(light.clone.url,/0\.6B-Base-4bit/)
 assert.match(high.clone.url,/1\.7B-Base-8bit/)
 assert.equal(light.design,high.design)
})
