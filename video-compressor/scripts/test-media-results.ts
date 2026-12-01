import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {FORMATS} from '../src/lib/media.ts'

// Synthetic owned footage: verify actual encoders, audio, orientation and untouched originals.
const ffmpeg=process.env.LIGHTVID_APP?join(process.env.LIGHTVID_APP,'Contents/MacOS/ffmpeg'):'/opt/homebrew/bin/ffmpeg'
const directory=await mkdtemp(join(tmpdir(),'lightvid-media-results-'))
function run(args:string[]){const r=spawnSync(ffmpeg,['-hide_banner','-y',...args],{encoding:'utf8',timeout:60000,maxBuffer:2*1024*1024});assert.equal(r.status,0,r.stderr||r.error?.message);return r.stderr}
const hash=async(path:string)=>createHash('sha256').update(await readFile(path)).digest('hex')
try{
 const source=join(directory,'source.mov'),rotated=join(directory,'rotated.mov')
 run(['-f','lavfi','-i','testsrc2=size=160x120:rate=24:duration=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',source])
 run(['-display_rotation','90','-i',source,'-c','copy',rotated])
 const before=await hash(rotated)
 for(const format of FORMATS){
  const output=join(directory,'converted.'+format.id)
  run(['-i',rotated,...format.args,output]);assert((await readFile(output)).length>1000)
  const decoded=run(['-i',output,'-f','null','-'])
  assert.match(decoded,/Audio:/,format.id+' keeps audio')
  if(format.id==='mp3'){assert.match(decoded,/Audio: mp3/);assert.doesNotMatch(decoded,/Video:/)}
  else{assert.match(decoded,/Video:/);assert.match(decoded,/120x160/,format.id+' preserves upright picture')}
 }
 assert.equal(await hash(rotated),before)
 console.log('MEDIA RESULTS: 5 formats decode, audio and orientation preserved, original unchanged PASS')
}finally{await rm(directory,{recursive:true,force:true})}
