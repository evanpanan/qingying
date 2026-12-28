import {totalmem} from 'node:os'
import {createHash} from 'node:crypto'
import {createReadStream,createWriteStream} from 'node:fs'
import {lstat,mkdir,link,rename,rm,statfs,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pipeline} from 'node:stream/promises'
import {launch} from './process.mjs'

const packs=JSON.parse(await readFile(new URL('./voice-models.json',import.meta.url),'utf8'))
// MLX Swift 0.33.1 uses MLX 0.32.5. Only extract the pinned Metal shaders, never run Python.
const wheel={url:'https://files.pythonhosted.org/packages/82/9f/de0f97f5f59cef6335c5a22ce9f262da0f1743f70e7ab080286f5fb3bdee/mlx_metal-0.32.5-py3-none-macosx_14_0_arm64.whl',size:45802982,sha256:'c662c3543b9c5da2cbe121269cdf099d14447a48dac2d4d3e96965df3629c787'}
const shader={path:'mlx.metallib',size:153125744,sha256:'ec8ff5107227f9f683f1d61c7940dbfc2a90fb199bf41dce11beb0db5393fca0',archive:wheel}
for(const model of Object.values(packs))model.files.push(shader)
export function selectModels(memory){
 return {clone:memory>=16*1024**3?packs.high:packs.clone,design:packs.design}
}
export const models=selectModels(totalmem())
const info=path=>lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e})
async function directory(path){
 await mkdir(path,{recursive:true,mode:0o700})
 if(!(await lstat(path)).isDirectory())throw Error('模型目录异常，未作清理')
}
async function verified(path,file){
 const entry=await info(path)
 if(!entry?.isFile()||entry.size!==file.size)return false
 const hash=createHash('sha256')
 for await(const chunk of createReadStream(path))hash.update(chunk)
 return hash.digest('hex')===file.sha256
}
async function download(path,file,url,fetcher,report,stage=false){
 const part=path+'.part'
 for(let attempt=0;attempt<3;attempt++){
  const entry=await info(part)
  if(entry&&!entry.isFile())throw Error('模型目录异常，未作清理')
  const offset=entry?.size||0
  if(offset===file.size&&await verified(part,file)){if(!stage)await rename(part,path);return}
  if(offset>=file.size)await rm(part,{force:true})
  const start=offset<file.size?offset:0
  try{
   const source=attempt===2?url.replace('https://huggingface.co/','https://hf-mirror.com/'):url
   const res=await fetcher(source,{headers:{'Accept-Encoding':'identity',...(start?{Range:'bytes='+start+'-'}:{})},signal:AbortSignal.timeout(900000)})
   const resume=res.status===206&&res.headers.get('content-range')==='bytes '+start+'-'+(file.size-1)+'/'+file.size
   if(!resume&&res.status!==200){await res.body?.cancel();throw Error()}
   if(!resume)await rm(part,{force:true})
   let size=resume?start:0
   await pipeline(res.body,async function*(chunks){
    for await(const chunk of chunks){
     size+=chunk.length
     if(size>file.size)throw Error()
     yield chunk
     report(size)
    }
   },createWriteStream(part,{flags:resume&&start?'a':'wx',mode:0o600}))
   if(await verified(part,file)){if(!stage)await rename(part,path);return}
   if(size>=file.size)await rm(part,{force:true})
  }catch(e){if(e.code==='ENOSPC')throw Error('磁盘空间不足')}
 }
 throw Error('音色模型下载或校验失败，请重试')
}
async function unpack(path,file){
 const archive=path+'.whl',tmp=path+'.tmp'
 try{
  await rm(tmp,{force:true})
  const task=launch('/usr/bin/unzip',['-p',archive,'mlx/lib/mlx.metallib'],false)
  task.child.stdin.end()
  await pipeline(task.child.stdout,createWriteStream(tmp,{flags:'wx'}))
  await task.done
  if(!await verified(tmp,file))throw Error('语音组件校验失败')
  await rename(tmp,path)
 }finally{await rm(archive,{force:true});await rm(tmp,{force:true})}
}
function check(kind){
 if(kind!=='clone'&&kind!=='design')throw Error('无效的音色模型')
}
export async function removeModel(root,kind){
 check(kind)
 await directory(root)
 await rm(join(root,kind),{recursive:true,force:true})
}
// Hard links keep the second model usable even if the first one is removed.
export async function modelStatus(root,catalog=models){
 const result={}
 for(const [kind,model] of Object.entries(catalog)){
  let bytes=0,remaining=0,shared=0
  const folder=join(root,kind)
  for(const file of model.files){
   const path=join(folder,file.path),entry=await info(path)
   if(entry?.isFile()){
    bytes+=entry.size
    if(entry.nlink>1)shared+=entry.size
   }
   const part=await info(path+(file.archive?'.whl':'')+'.part')
   bytes+=part?.size||0
   if(entry?.size!==file.size){
    const other=kind==='clone'?'design':'clone'
    const match=catalog[other].files.find(f=>f.sha256===file.sha256)
    if(!match||(await info(join(root,other,match.path)))?.size!==file.size)
     remaining+=Math.max(0,(file.archive||file).size-(part?.size||0))
   }
  }
  result[kind]={bytes,shared,remaining}
 }
 return result
}
// Keep the installed lightweight model usable offline while upgrading. The two
// changed files stay in verified .part files until the entire pack is ready.
export async function ensureModel(root,kind,progress=()=>{},{catalog=models,fetcher=fetch,legacy=packs.clone}={}){
 check(kind)
 const upgrade=kind==='clone'&&catalog.clone!==legacy
 const folder=join(root,kind)
 await directory(root);await directory(folder);await directory(join(folder,'speech_tokenizer'))
 let fallback=false
 if(upgrade){
  const weights=legacy.files.find(f=>f.path==='model.safetensors')
  fallback=!!weights&&(await info(join(folder,weights.path)))?.size===weights.size
 }
 try{
  return await install(root,kind,progress,catalog,fetcher,fallback)
 }catch(error){
  if(!fallback)throw error
  for(const file of legacy.files)if(!await verified(join(folder,file.path),file))throw error
  return folder
 }
}
async function install(root,kind,progress,catalog,fetcher,stage){
 const folder=join(root,kind),other=kind==='clone'?'design':'clone'
 const pending=[]
 for(const file of catalog[kind].files){
  const path=join(folder,file.path)
  if(await verified(path,file))continue
  if(!stage)await rm(path,{force:true})
  const match=catalog[other].files.find(f=>f.sha256===file.sha256)
  if(!stage&&match&&await verified(join(root,other,match.path),file)){
   await link(join(root,other,match.path),path)
  }else pending.push(file)
 }
 const total=pending.reduce((sum,f)=>sum+(f.archive||f).size,0)
 const disk=await statfs(folder)
 let space=0
 for(const f of pending){
  const part=await info(join(folder,f.path)+(f.archive?'.whl':'')+'.part')
  space+=f.size+(f.archive?.size||0)-Math.min(part?.size||0,(f.archive||f).size)
 }
 if(pending.length&&disk.bavail*disk.bsize<space+64*1024*1024)throw Error('磁盘空间不足')
 let complete=0,last=-1
 for(const file of pending){
  const path=join(folder,file.path),source=file.archive||file
  await download(file.archive?path+'.whl':path,source,source.url||catalog[kind].url+file.path,fetcher,bytes=>{
   const percent=Math.floor(100*(complete+bytes)/total)
   if(percent>last){last=percent;progress('正在下载音色模型 · '+percent+'%')}
  },stage&&!file.archive)
  if(file.archive)await unpack(path,file)
  complete+=source.size
 }
 if(stage)for(const file of pending){
  if(!file.archive)await rename(join(folder,file.path+'.part'),join(folder,file.path))
 }
 return folder
}
