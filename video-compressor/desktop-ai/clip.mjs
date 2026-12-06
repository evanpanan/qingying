import {readFile,mkdir,rm} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {launch} from './process.mjs'
import {captionLayout} from './translation-render.mjs'
const emit=text=>process.stdout.write(JSON.stringify({progress:0,text})+'\n')
export function validClip(spec){return Number.isFinite(spec.start)&&Number.isFinite(spec.end)&&spec.start>=0&&spec.end>spec.start&&spec.end-spec.start<=70.01&&Array.isArray(spec.clipRows)&&spec.clipRows.length>0&&spec.clipRows.length<=120&&spec.clipRows.every(r=>typeof r.text==='string'&&r.text.trim()&&r.text.length<=3000&&Number.isFinite(r.start)&&Number.isFinite(r.end)&&r.start>=0&&r.end>r.start&&r.end<=spec.end-spec.start+.2)}
export async function renderClip(spec){
 if(!validClip(spec))throw Error('短片选段无效')
 const dir=join(dirname(spec.output),'clip-captions');await mkdir(dir,{recursive:true})
 const sharp=(await import('sharp')).default,scale=Math.min(1,1920/Math.max(spec.width,spec.height)),width=Math.max(8,Math.round(spec.width*scale/2)*2),height=Math.max(8,Math.round(spec.height*scale/2)*2)
 const args=['-y','-ss',String(spec.start),'-i',spec.input],filters=[`[0:v]scale=${width}:${height},setsar=1,setpts=PTS-STARTPTS[v0]`]
 const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
 try{
  emit('正在生成短片字幕…')
  for(let i=0;i<spec.clipRows.length;i++){
   const row=spec.clipRows[i],{font,lines,height:h}=captionLayout(row.text,width),name=join(dir,`${i}.png`)
   const svg=`<svg width="${width}" height="${h}" xmlns="http://www.w3.org/2000/svg"><text x="50%" font-family="PingFang SC, sans-serif" font-weight="600" font-size="${font}" text-anchor="middle" fill="white" stroke="#101710" stroke-width="${Math.max(3,font*.14)}" paint-order="stroke fill">${lines.map((line,n)=>`<tspan x="50%" y="${8+font+n*font*1.4}">${escape(line)}</tspan>`).join('')}</text></svg>`
   await sharp(Buffer.from(svg)).png().toFile(name);args.push('-threads','1','-i',name)
   filters.push(`[v${i}][${i+1}:v]overlay=x=0:y=H-h-${Math.max(8,Math.round(height*.035))}:enable='gte(t,${row.start.toFixed(3)})*lt(t,${row.end.toFixed(3)})':eof_action=repeat[v${i+1}]`)
  }
  emit('正在生成短片…')
  const task=launch(spec.ffmpeg,[...args,'-filter_complex_threads','1','-filter_complex',filters.join(';'),'-map',`[v${spec.clipRows.length}]`,'-map','0:a?','-t',String(spec.end-spec.start),'-c:v','libx264','-threads','4','-preset','fast','-crf','22','-pix_fmt','yuv420p','-c:a','aac','-sn','-movflags','+faststart',spec.output],true);await task.done
  const info=await readFile(spec.output);if(info.length<1024)throw Error('短片未生成，请重试')
  emit('短片已生成')
 }finally{await rm(dir,{recursive:true,force:true})}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){renderClip(JSON.parse(await readFile(process.argv[2],'utf8'))).catch(e=>{console.error(e.message);process.exitCode=1})}
