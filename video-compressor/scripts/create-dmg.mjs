import {mkdtemp,rename,rm} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
export async function createDmg(staging,name,output,{run=spawnSync,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 const scratch=await mkdtemp(join(dirname(output),'.lightvid-dmg-')),temporary=join(scratch,'image.dmg')
 try{for(let attempt=0;attempt<3;attempt++){
  const result=run('hdiutil',['create','-volname',name,'-srcfolder',staging,'-format','UDZO','-ov',temporary],{encoding:'utf8',maxBuffer:10*1024*1024})
  if(result.status===0){await rename(temporary,output);return}
  const message=result.error?.message||String(result.stderr||result.stdout||'DMG creation failed')
  if(!/resource busy/i.test(message)||attempt===2)throw Error(message.trim())
  console.warn(`DMG resource busy; retry ${attempt+1}/2`);await rm(temporary,{force:true});await wait((attempt+1)*2000)
 }}finally{await rm(scratch,{recursive:true,force:true})}
}
if(process.argv[1]===fileURLToPath(import.meta.url))createDmg(...process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1})
