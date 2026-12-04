import { readdir, stat, realpath, cp, mkdir, chmod, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
const serviceRequire=createRequire(import.meta.url)
const root='.vercel/output/functions',functions=[]
async function find(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.name.endsWith('.func'))functions.push(path);else if(entry.isDirectory())await find(path)}}
await find(root)
const expected=['__server.func','.well-known/workflow/v1/flow.func','.well-known/workflow/v1/webhook/[token].func','api/v1/transcriptions.func','api/v1/transcriptions/[id].func'].sort()
if(JSON.stringify(functions.map(p=>relative(root,p)).sort())!==JSON.stringify(expected))throw Error('Unexpected/missing backend functions: '+functions.map(p=>relative(root,p)).join(', '))
for(const alias of ['api/v1/transcriptions.func','api/v1/transcriptions/[id].func'])if(await realpath(join(root,alias))!==await realpath(join(root,'__server.func')))throw Error('API alias points outside reviewed backend')
if(process.platform!=='linux')throw Error('Deployable binary validation requires Linux; local macOS build is not a Linux deployment check')
const binary=serviceRequire.resolve('@ffmpeg-installer/linux-x64/ffmpeg')
const elf=await readFile(binary)
if(!elf.subarray(0,4).equals(Buffer.from([127,69,76,70])) || elf[18]!==62)throw Error('FFmpeg is not the reviewed Linux x64 binary')
// require.resolve is dynamic in the workflow bundle: explicitly include its data file.
const flow=functions.find(p=>p.endsWith('/flow.func'))
const target=join(flow,'node_modules/@ffmpeg-installer/linux-x64')
await mkdir(target,{recursive:true});await cp(binary,join(target,'ffmpeg'));await chmod(join(target,'ffmpeg'),0o755)
await cp(serviceRequire.resolve('@ffmpeg-installer/linux-x64/package.json'),join(target,'package.json'))
const executable=join(target,'ffmpeg')
const encoded=execFileSync(executable,['-nostdin','-v','error','-f','s16le','-ar','16000','-ac','1','-i','pipe:0','-c:a','libopus','-b:a','24k','-f','ogg','pipe:1'],{input:Buffer.alloc(3200),timeout:10000,maxBuffer:1024*1024})
const decoded=execFileSync(executable,['-nostdin','-v','error','-i','pipe:0','-ac','1','-ar','16000','-f','s16le','pipe:1'],{input:encoded,timeout:10000,maxBuffer:1024*1024})
if(!encoded.length || decoded.length<3000)throw Error('Packaged FFmpeg cannot encode/decode the task audio format')
async function bytes(path,ancestors=new Set()) {const resolved=await realpath(path);if(ancestors.has(resolved))throw Error('Cyclic build symlink');const info=await stat(path);if(!info.isDirectory())return info.size;const next=new Set(ancestors).add(resolved);let size=0;for(const name of await readdir(path))size+=await bytes(join(path,name),next);return size}
for(const path of functions){const size=await bytes(path);if(size>240*1024*1024)throw Error('Backend function exceeds 240 MiB safety budget');console.log(`${relative(root,path)}: ${(size/1024/1024).toFixed(1)} MiB`)}
