import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
const app=resolve(process.env.LIGHTVID_APP||'src-tauri/target/release/bundle/macos/轻影.app'),ff=process.env.LIGHTVID_FFMPEG||join(app,'Contents/MacOS/ffmpeg'),node=process.env.LIGHTVID_NODE||join(app,'Contents/MacOS/node'),runtime=process.env.LIGHTVID_CLIP_RUNTIME?resolve(process.env.LIGHTVID_CLIP_RUNTIME):join(app,'Contents/Resources/desktop-ai/clip.mjs'),dir=await mkdtemp(join(tmpdir(),'lightvid-clips-'))
function run(binary,args,allowFailure=false){const r=spawnSync(binary,args,{maxBuffer:20*1024*1024,timeout:120000});if(!allowFailure&&r.status!==0)throw Error(r.error?.message||String(r.stderr));return r}
try{
 const input=join(dir,'input.mp4'),output=join(dir,'clip.mp4'),spec=join(dir,'spec.json')
 run(ff,['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=blue:s=360x640:d=10','-f','lavfi','-i','sine=frequency=440:duration=10','-vf','drawbox=x=20:y=50:w=80:h=24:color=white:t=fill','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',input])
 await writeFile(spec,JSON.stringify({input,output,ffmpeg:ff,width:360,height:640,start:2,end:8,clipRows:[{text:'Hello LightVid',start:0,end:1},{text:'自动生成完整短片',start:3,end:4}]}))
 run(node,[runtime,spec]);const info=String(run(ff,['-i',output],true).stderr)
 if(!/360x640/.test(info)||!info.includes('Audio:'))throw Error('Clip must retain portrait ratio and audio')
 const duration=/Duration: (\d+):(\d+):([\d.]+)/.exec(info);if(!duration||Math.abs(Number(duration[1])*3600+Number(duration[2])*60+Number(duration[3])-6)>.2)throw Error('Clip duration mismatch')
 const counts=[.3,2,3.3].map(time=>{const bytes=run(ff,['-loglevel','error','-ss',String(time),'-i',output,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']).stdout;let count=0;for(let i=0;i<bytes.length;i+=3)if(Math.min(bytes[i],bytes[i+1],bytes[i+2])>180)count++;return count})
 if(counts.some(n=>n<1800||n>2100)||Math.max(...counts)-Math.min(...counts)>50)throw Error('Original image marks changed or extra captions were added')
 console.log('Bundled auto clips verified: 6s, 360x640, audio, no added captions (including legacy row input)',counts)
}finally{await rm(dir,{recursive:true,force:true})}
