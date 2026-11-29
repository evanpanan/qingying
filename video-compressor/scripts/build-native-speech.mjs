import {spawnSync} from 'node:child_process'
import {readFile,writeFile,mkdir,mkdtemp,chmod,copyFile,access} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
if(process.platform!=='darwin')process.exit(0)
const revision='96ec4d9823e9d0211944172da35f9f29134af990',archiveHash='4d46e659151f31535b3947e322a58b0c604d3cbe93dfb284294e989a19d25ad7',source=resolve('desktop-ai/native/speech.cpp'),target=resolve('desktop-ai/native/lightvid-whisper'),marker=target+'.json',profile='portable-armv8',digest=createHash('sha256').update(await readFile(source)).digest('hex')
try{const previous=JSON.parse(await readFile(marker,'utf8'));await access(target);if(previous.revision===revision&&previous.source===digest&&previous.profile===profile)process.exit(0)}catch{}
const dir=await mkdtemp(join(tmpdir(),'lightvid-whisper-build-')),archive=join(dir,'source.tar.gz'),upstream=join(dir,'source'),build=join(dir,'build')
let bytes;if(process.env.LIGHTVID_WHISPER_SOURCE_ARCHIVE)bytes=await readFile(process.env.LIGHTVID_WHISPER_SOURCE_ARCHIVE);else{const r=await fetch(`https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/${revision}`,{signal:AbortSignal.timeout(240000)});if(!r.ok)throw Error('语音引擎源码下载失败');bytes=Buffer.from(await r.arrayBuffer())}
if(createHash('sha256').update(bytes).digest('hex')!==archiveHash)throw Error('语音引擎源码校验失败')
await writeFile(archive,bytes);await mkdir(upstream,{recursive:true})
function run(cmd,args){const r=spawnSync(cmd,args,{stdio:'inherit'});if(r.status!==0)throw Error('原生语音引擎构建失败')}
run('tar',['-xzf',archive,'-C',upstream,'--strip-components=1'])
await writeFile(join(dir,'CMakeLists.txt'),`cmake_minimum_required(VERSION 3.16)\nproject(lightvid_speech LANGUAGES C CXX)\nset(BUILD_SHARED_LIBS OFF CACHE BOOL "" FORCE)\nset(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)\nset(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)\nset(GGML_NATIVE OFF CACHE BOOL "" FORCE)\nset(GGML_CPU_ARM_ARCH armv8-a CACHE STRING "" FORCE)\nset(BLA_VENDOR Apple CACHE STRING "" FORCE)\nset(GGML_METAL ON CACHE BOOL "" FORCE)\nset(GGML_METAL_EMBED_LIBRARY ON CACHE BOOL "" FORCE)\nadd_subdirectory("${upstream}" whisper)\nadd_executable(lightvid-whisper "${source}")\ntarget_compile_features(lightvid-whisper PRIVATE cxx_std_17)\ntarget_link_libraries(lightvid-whisper PRIVATE whisper)\n`)
const cmake=process.env.LIGHTVID_CMAKE||'cmake';run(cmake,['-S',dir,'-B',build,'-DCMAKE_BUILD_TYPE=Release','-DCMAKE_OSX_DEPLOYMENT_TARGET=12.0']);run(cmake,['--build',build,'--target','lightvid-whisper','-j','4'])
await copyFile(join(build,'lightvid-whisper'),target);await chmod(target,0o755);await writeFile(marker,JSON.stringify({revision,source:digest,profile}));await copyFile(join(upstream,'LICENSE'),resolve('desktop-ai/native/WHISPER_LICENSE'));console.log('原生语音引擎已就绪')
