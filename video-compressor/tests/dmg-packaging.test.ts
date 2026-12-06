import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,readFile,rm,readdir} from 'node:fs/promises'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createDmg} from '../scripts/create-dmg.mjs'
test('DMG retries a busy image service with bounded waits and keeps the existing output on failure',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'lightvid-dmg-test-')),output=join(dir,'release.dmg');let calls=0,waits:number[]=[]
 try{await writeFile(output,'previous');await createDmg(dir,'LightVid',output,{run:(_cmd:any,args:any[])=>{calls++;if(calls<3)return {status:1,stderr:'hdiutil: create failed - Resource busy'};writeFileSync(args.at(-1),'new');return {status:0}},wait:async(ms:number)=>{waits.push(ms)}});assert.equal(calls,3);assert.deepEqual(waits,[2000,4000]);assert.equal(await readFile(output,'utf8'),'new')
  for(const message of ['No space left on device','Resource busy']){calls=0;waits=[];await assert.rejects(()=>createDmg(dir,'LightVid',output,{run:()=>{calls++;return {status:1,stderr:message}},wait:async(ms:number)=>{waits.push(ms)}}));assert.equal(calls,message==='Resource busy'?3:1);assert.equal(await readFile(output,'utf8'),'new');assert.deepEqual(await readdir(dir),['release.dmg'])}
 }finally{await rm(dir,{recursive:true,force:true})}
})
