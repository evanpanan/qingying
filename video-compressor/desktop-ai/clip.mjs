import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {launch} from './process.mjs'
const emit=text=>process.stdout.write(JSON.stringify({progress:0,text})+'\n')
// Legacy clipRows remain accepted but are never rendered into the picture.
export function validClip(spec){return Number.isFinite(spec.start)&&Number.isFinite(spec.end)&&spec.start>=0&&spec.end>spec.start&&spec.end-spec.start<=70.01&&(spec.clipRows===undefined||Array.isArray(spec.clipRows)&&spec.clipRows.length<=120&&spec.clipRows.every(r=>typeof r.text==='string'&&r.text.trim()&&r.text.length<=3000&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start>=0&&r.end>r.start&&r.end<=spec.end-spec.start+.2))}
export async function renderClip(spec){
 if(!validClip(spec))throw Error('短片选段无效')
 const scale=Math.min(1,1920/Math.max(spec.width,spec.height)),width=Math.max(8,Math.round(spec.width*scale/2)*2),height=Math.max(8,Math.round(spec.height*scale/2)*2)
 emit('正在生成短片…')
 await launch(spec.ffmpeg,['-y','-ss',String(spec.start),'-i',spec.input,'-vf',`scale=${width}:${height},setsar=1,setpts=PTS-STARTPTS`,'-map','0:v:0','-map','0:a?','-t',String(spec.end-spec.start),'-c:v','libx264','-threads','4','-preset','fast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-sn','-movflags','+faststart',spec.output],true).done
 if((await readFile(spec.output)).length<1024)throw Error('短片未生成，请重试')
 emit('短片已生成')
}
if(process.argv[1]===fileURLToPath(import.meta.url)){renderClip(JSON.parse(await readFile(process.argv[2],'utf8'))).catch(e=>{console.error(e.message);process.exitCode=1})}
