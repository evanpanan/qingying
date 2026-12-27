// Exercise the installed sidecars with the desktop command line and Chinese paths.
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {mkdirSync, readFileSync, statSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

assert.equal(process.env.LIGHTVID_RUNNER, 'github-hosted')
assert.equal(process.platform, 'win32')
const [dir, kind] = process.argv.slice(2)
const app = readFileSync(process.argv[4])
const marker = kind === 'exe' ? 'NSS' : 'MSI'
assert(app.includes('__TAURI_BUNDLE_TYPE_VAR_'+marker) && !app.includes('__TAURI_BUNDLE_TYPE_VAR_UNK'), 'Missing Tauri installer type')
console.log('Installer type',marker)
const promo = 'https://raw.githubusercontent.com/evanpanan/qingying/4cb680e7f1ac58dd0c20b73831fc54e91098fd31/promo-video/out/qingying-promo-nobgm.mp4'
const digest = '182bf8cb6d48127a4a1c497d87ad158cfd05ac1d4d0f1bd2af5cd2f95f6d3649'
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const run = (bin,args) => execFileSync(join(dir,bin+'.exe'),args,{windowsHide:true,encoding:'utf8',timeout:120000})
const engine = JSON.parse(run('yt-dlp',['--lightvid-info']))
assert.equal(engine.name,'LightVid / yt-dlp')
assert(engine.extractors>100)
assert.equal(run('node',['--version']).trim(),'v22.24.0')
assert.match(run('ffmpeg',['-version']),/^ffmpeg version 9\.1[-\s]/)
console.log(kind,'extractor',engine.version,'count',engine.extractors)
const folder = join(process.env.USERPROFILE,'Downloads','轻影')
mkdirSync(folder,{recursive:true})
const base = join(folder,kind+'-验收')
const input = base+'.mp4'
const download = () => run('yt-dlp',[
  '--ignore-config','--js-runtimes','node:'+join(dir,'node.exe'),'--no-playlist','--no-warnings',
  '--no-overwrites','--no-simulate','--newline','--socket-timeout','15','--retries','1',
  '--ffmpeg-location',join(dir,'ffmpeg.exe'),'--print','after_move:LIGHTVID_FILE:%(filepath)s',
  '-o',base+'.%(ext)s','-f','b','--force-generic-extractor','--referer','https://raw.githubusercontent.com/','--',promo,
])
let stdout
for(let attempt=0; ; attempt++){
  try {
    stdout = download()
    break
  } catch(error) {
    if(attempt >= 2 || !/HTTP Error (429|50[0234])\b/.test(error.stderr))throw error
    console.log('Temporary fixture host failure, retrying')
    await sleep(3000 * 2**attempt)
  }
}
assert.equal(sha(input),digest)
const output = base+'-压缩.mp4'
const audio = base+'.mp3'
const ffmpeg = args => run('ffmpeg',['-v','error','-xerror','-nostdin',...args])
ffmpeg(['-i',input,'-vcodec','libx264','-crf','32','-preset','medium','-acodec','aac','-b:a','128k','-movflags','+faststart','-vf','scale=854:-2',output])
ffmpeg(['-i',input,'-vn','-c:a','libmp3lame','-b:a','192k',audio])
for(const file of [output,audio]){
  assert(statSync(file).size>0)
  ffmpeg(['-i',file,'-f','null','-'])
}
assert(statSync(output).size<statSync(input).size)
assert.equal(sha(input),digest)
console.log(kind,'source SHA256 verified; bytes',statSync(input).size,'->',statSync(output).size,'MP3',statSync(audio).size)
assert.equal(stdout.trim().split(/\r?\n/).at(-1),'LIGHTVID_FILE:'+input)
