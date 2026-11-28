import {spawnSync} from 'node:child_process'
import {readFile,writeFile,mkdir,chmod,rename} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
if(process.platform!=='darwin')process.exit(0)
const root=resolve('.'),dir=resolve('desktop-ai/native'),models=resolve('desktop-ai/models'),binary=join(dir,'lightvid-inpaint'),sourceHash='593eba0b7e04730f1b61c0a3cbca68d97d8d6a7ff5c6a44a7b9d7fcd880fc5ae',hash=x=>createHash('sha256').update(x).digest('hex')
await mkdir(models,{recursive:true});let r=spawnSync('xcrun',['swiftc','-O','-swift-version','5','-target',`${process.arch==='arm64'?'arm64':'x86_64'}-apple-macosx12.0`,join(dir,'inpaint.swift'),'-o',binary],{stdio:'inherit'});if(r.status!==0)throw Error('原生修复引擎编译失败');await chmod(binary,0o755)
try{const m=JSON.parse(await readFile(join(models,'MI-GAN.manifest.json'),'utf8'));if(m.formatVersion===1&&m.sourceHash===sourceHash&&hash(await readFile(join(models,'MI-GAN.mlpackage/Data/com.apple.CoreML/weights/weight.bin')))===m.weightHash)process.exit(0)}catch{}
const source=process.env.LIGHTVID_INPAINT_MODEL_PATH||join(process.env.RUNNER_TEMP||tmpdir(),'lightvid-migan-source.onnx');let valid=false;try{valid=hash(await readFile(source))===sourceHash}catch{}
if(!valid){let downloaded=false;for(const host of ['https://huggingface.co','https://hf-mirror.com']){try{const res=await fetch(`${host}/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan.onnx`,{signal:AbortSignal.timeout(180000)});if(!res.ok)throw Error(`HTTP ${res.status}`);const bytes=Buffer.from(await res.arrayBuffer());if(hash(bytes)!==sourceHash)throw Error('模型校验失败');await writeFile(source+'.tmp',bytes);await rename(source+'.tmp',source);downloaded=true;break}catch(error){console.log('Retry model source:',error.message)}}if(!downloaded)throw Error('无法下载并校验原生修复模型')}
r=spawnSync(process.env.LIGHTVID_MODEL_BUILD_PYTHON||'python3',[resolve('scripts/convert-inpaint-model.py'),source,join(models,'MI-GAN.mlpackage')],{cwd:root,stdio:'inherit'});if(r.status!==0)throw Error('原生修复模型构建失败')
