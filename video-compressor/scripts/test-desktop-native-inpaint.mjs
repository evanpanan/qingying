import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),app=process.env.LIGHTVID_APP,node=app?join(app,'Contents/MacOS/node'):process.execPath,ffmpeg=app?join(app,'Contents/MacOS/ffmpeg'):'/opt/homebrew/bin/ffmpeg',runtime=app?join(app,'Contents/Resources/desktop-ai'):join(root,'desktop-ai'),dir=await mkdtemp(join(tmpdir(),'lightvid-native-ai-'))
function run(bin,args){const r=spawnSync(bin,args,{encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});assert.equal(r.status,0,r.stderr||r.error?.message);return r}
try{const input=join(dir,'source.mp4'),output=join(dir,'output.mp4'),spec=join(dir,'spec.json');run(ffmpeg,['-v','error','-y','-f','lavfi','-i','testsrc2=s=160x160:r=30:d=0.4','-c:v','libx264',input]);await writeFile(spec,JSON.stringify({input,output,ffmpeg,mode:'ai',width:160,height:160,start:0,end:.4,duration:.4,preview:false,regions:[{x:.1,y:.1,width:.2,height:.2}]}));const events=run(node,[join(runtime,'repair.mjs'),spec]).stdout.trim().split('\n').map(JSON.parse);assert(events.some(e=>e.text?.includes('Mac 原生 AI 加速')),'native backend must not silently fall back');const decoded=run(ffmpeg,['-i',output,'-progress','pipe:1','-map','0:v:0','-f','null','-']);assert.match(decoded.stderr,/160x160/);assert.match(decoded.stderr,/30 fps/);assert.match(decoded.stdout,/frame=12(?:\n|\r)/);console.log('NATIVE AI: verified model + native hardware path + original dimensions + original 30fps + 12 actual frames PASS')
}finally{await rm(dir,{recursive:true,force:true})}
