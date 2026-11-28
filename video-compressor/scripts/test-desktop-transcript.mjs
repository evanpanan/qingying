import assert from 'node:assert/strict'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),app=process.env.LIGHTVID_APP,node=app?join(app,'Contents/MacOS/node'):process.execPath,ffmpeg=app?join(app,'Contents/MacOS/ffmpeg'):'/opt/homebrew/bin/ffmpeg',runtime=app?join(app,'Contents/Resources/desktop-ai'):join(root,'desktop-ai'),dir=await mkdtemp(join(tmpdir(),'lightvid-transcript-'))
function run(bin,args){const r=spawnSync(bin,args,{encoding:'utf8',timeout:600000,maxBuffer:4*1024*1024});assert.equal(r.status,0,r.stderr||r.error?.message);return r.stdout}
try{const output=join(dir,'transcript.json'),spec=join(dir,'spec.json');await writeFile(spec,JSON.stringify({input:join(root,'tests/fixtures/translation-zh.mp3'),output,ffmpeg,start:0,end:6,cacheDir:process.env.LIGHTVID_SPEECH_CACHE||join(tmpdir(),'lightvid-speech-models')}));const events=run(node,[join(runtime,'transcribe.mjs'),spec]).trim().split('\n').map(JSON.parse),result=JSON.parse(await readFile(output,'utf8'));assert(/[\u3400-\u9fff]/.test(result.text),'must preserve Chinese, not translate to English');assert(result.rows.length>0);assert(result.rows.every(r=>r.end>r.start&&r.start>=0&&r.end<=6));assert(result.srt.includes('-->'));assert.equal(events.at(-1).progress,100);console.log('PACKAGED TRANSCRIPT: real Chinese audio + original language + timed rows + TXT/SRT data PASS')
}finally{await rm(dir,{recursive:true,force:true})}
