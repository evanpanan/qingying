import {readFile,access} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {launch} from './process.mjs'
import {textMask,hasTextMask} from './text-mask.mjs'
const root=dirname(fileURLToPath(import.meta.url)),n=512*512,sourceHash='593eba0b7e04730f1b61c0a3cbca68d97d8d6a7ff5c6a44a7b9d7fcd880fc5ae'
export async function createNativeInpaint(){
 if(process.platform!=='darwin'||process.env.LIGHTVID_AI_BACKEND==='cpu')return null
 const model=join(root,'models/MI-GAN.mlpackage'),binary=join(root,'native/lightvid-inpaint');await access(binary)
 const manifest=JSON.parse(await readFile(join(root,'models/MI-GAN.manifest.json'),'utf8')),weight=await readFile(join(model,'Data/com.apple.CoreML/weights/weight.bin'))
 if(manifest.formatVersion!==1||manifest.sourceHash!==sourceHash||createHash('sha256').update(weight).digest('hex')!==manifest.weightHash)throw Error('原生修复模型校验失败')
 const task=launch(binary,[model],false),sharp=(await import('sharp')).default
 let pending=null,chunks=[],size=0,failed=null,tail='',isReady=false,readyResolve,readyReject
 const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject}),timer=setTimeout(()=>{task.child.kill();readyReject(Error('原生模型加载超时'))},60000)
 task.child.stderr.on('data',chunk=>{tail=(tail+chunk.toString()).slice(-2000);if(tail.includes('LIGHTVID_READY')){clearTimeout(timer);isReady=true;readyResolve()}})
 task.child.stdout.on('data',chunk=>{if(!pending)return;chunks.push(chunk);size+=chunk.length;if(size>=n*3){const data=Buffer.concat(chunks);if(data.length!==n*3){failed=Error('原生修复画面大小错误');pending.reject(failed)}else pending.resolve(data);pending=null;chunks=[];size=0}})
 task.done.catch(error=>{failed=error;readyReject(error);pending?.reject(error)});task.child.once('close',()=>{clearTimeout(timer);if(!isReady)readyReject(Error(tail||'原生修复引擎未启动'));if(pending){failed=Error(tail||'原生修复引擎已结束');pending.reject(failed);pending=null}})
 try{await ready}catch(error){clearTimeout(timer);task.child.kill();throw error}
 async function predict(rgb,mask){if(failed)throw failed;const response=new Promise((resolve,reject)=>{pending={resolve,reject}});response.catch(()=>{});const packet=Buffer.concat([rgb,mask]);if(!task.child.stdin.write(packet))await once(task.child.stdin,'drain');return response}
 return {async inpaint(source,width,height,regions,stats){let frame=Buffer.from(source);for(const r of regions){
 const fine=hasTextMask(r)?textMask(frame,width,height,r):null;if(fine&&!fine.pixels)continue;if(fine&&fine.coverage>.65)throw Error('文字范围不可靠，请缩小选区或使用整个选区修补')
 const px=Math.max(0,Math.min(width-1,Math.floor(r.x*width))),py=Math.max(0,Math.min(height-1,Math.floor(r.y*height))),pw=Math.min(width-px,Math.ceil(r.width*width)),ph=Math.min(height-py,Math.ceil(r.height*height)),pad=Math.max(48,Math.round(Math.max(pw,ph)*.35)),x=Math.max(0,px-pad),y=Math.max(0,py-pad),w=Math.min(width-x,pw+pad*2),h=Math.min(height-y,ph+pad*2)
 const crop=await sharp(frame,{raw:{width,height,channels:3}}).extract({left:x,top:y,width:w,height:h}).resize(512,512,{fit:'fill',kernel:'linear'}).raw().toBuffer(),mask=Buffer.alloc(n,255)
 for(let b=0;b<512;b++)for(let a=0;a<512;a++){const sx=x+(a+.5)*w/512,sy=y+(b+.5)*h/512;if(sx>=px&&sx<px+pw&&sy>=py&&sy<py+ph&&(!fine||fine.mask[Math.min(height-1,Math.floor(sy))*width+Math.min(width-1,Math.floor(sx))]))mask[b*512+a]=0}
 if(!mask.includes(0))continue
 const result=await predict(crop,mask);stats.inferences++
 const restored=await sharp(result,{raw:{width:512,height:512,channels:3}}).resize(w,h,{fit:'fill',kernel:'linear'}).raw().toBuffer()
 for(let b=py;b<py+ph;b++)for(let a=px;a<px+pw;a++)if(!fine||fine.mask[b*width+a]){const src=((b-y)*w+(a-x))*3,dst=(b*width+a)*3;frame[dst]=restored[src];frame[dst+1]=restored[src+1];frame[dst+2]=restored[src+2]}
 }return frame},async close(){task.child.stdin.end();await task.done},cancel(){task.child.kill('SIGKILL')}}
}
