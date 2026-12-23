import {spawnSync} from 'node:child_process'
import {copyFile,chmod,mkdtemp,rm,readdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'

if(process.platform!=='darwin'||process.arch!=='arm64')process.exit(0)
const project=resolve('scripts/voice-engine'),target=resolve('desktop-ai/native/lightvid-voice')
const scratch=process.env.LIGHTVID_VOICE_BUILD||await mkdtemp(join(tmpdir(),'lightvid-voice-'))
const run=(cmd,args)=>{
 const r=spawnSync(cmd,args,{stdio:'inherit',cwd:project})
 if(r.status!==0)throw Error('Failed to build native voice engine: '+cmd)
}
try{
 // MLX shaders are fetched and verified on demand. Do not compile/package the Metal bundle.
 run('xcrun',['swift','build','--build-system','native','--disable-automatic-resolution','-c','release','--scratch-path',scratch,'-j','4'])
 await copyFile(join(scratch,'arm64-apple-macosx/release/LightVidVoice'),target)
 await chmod(target,0o755)
 run('strip',['-x',target])
 run('codesign',['--force','--sign','-',target])
 run('codesign',['--verify',target])
 const dir=join(scratch,'checkouts'),licenses=[]
 for(const dep of [...await readdir(dir),'mlx-swift/Source/Cmlx/mlx','mlx-swift/Source/Cmlx/mlx-c']){
  const name=(await readdir(join(dir,dep))).find(n=>/^LICENSE(\.md|\.txt)?$/i.test(n))
  if(!name)throw Error('Missing license: '+dep)
  licenses.push(dep+'\n'+await readFile(join(dir,dep,name),'utf8'))
  for(const file of await readdir(join(dir,dep)))if(/^NOTICE(\.md|\.txt)?$/i.test(file))licenses.push(await readFile(join(dir,dep,file),'utf8'))
 }
 await writeFile(resolve('desktop-ai/native/VOICE_LICENSES.txt'),licenses.join('\n\n'))
}finally{
 if(!process.env.LIGHTVID_VOICE_BUILD)await rm(scratch,{recursive:true,force:true})
}
