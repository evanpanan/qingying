import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
const dir=await mkdtemp(join(tmpdir(),'lightvid-workflow-test-')),port=43000+Math.floor(Math.random()*1000),base=`http://127.0.0.1:${port}`,key='test-key-'.repeat(8)
const env={...process.env,VERCEL:'',HOST:'127.0.0.1',PORT:String(port),WORKFLOW_LOCAL_BASE_URL:base,WORKFLOW_LOCAL_DATA_DIR:dir,LIGHTVID_TASK_SECRET:'test-secret-'.repeat(8),LIGHTVID_TRANSCRIPTION_WORKER_KEY:'',LIGHTVID_API_CLIENTS:JSON.stringify([{id:'first',keys:[key],jobsPerHour:2},{id:'other',keys:['other-key-'.repeat(8)]}])}
let child, diagnostic="", last=""
async function launch(){child=spawn(process.execPath,['.output/server/index.mjs'],{env,stdio:['ignore','pipe','pipe']});child.stdout.on('data',chunk=>{diagnostic=(diagnostic+chunk.toString()).slice(-8000)});child.stderr.on('data',chunk=>{diagnostic=(diagnostic+chunk.toString()).slice(-8000)});for(let i=0;i<100;i++){try{const response=await fetch(base+'/api/v1/transcriptions',{method:'POST'});if(response.status===401)return;last=String(response.status)+' '+(await response.text()).slice(0,500)}catch{}await new Promise(r=>setTimeout(r,100))}throw Error('Backend did not become ready: '+last+' '+diagnostic)}
async function stop(){const exited=once(child,'exit');child.kill('SIGKILL');await exited}
const headers={Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':'stable-video-request'}
const post=(url='https://x.com/example/status/123',extra={})=>fetch(base+'/api/v1/transcriptions',{method:'POST',headers:{...headers,...extra},body:JSON.stringify({url})})
try{
 await launch()
 assert.equal((await fetch(base+'/api/v1/transcriptions',{method:'POST'})).status,401)
 const submitted=await post();assert.equal(submitted.status,202);const first=await submitted.json()
 const duplicates=await Promise.all(Array.from({length:5},()=>post()))
 for(const r of duplicates){assert.equal(r.status,202);assert.equal((await r.json()).id,first.id)}
 assert.equal((await post('https://x.com/example/status/456')).status,409)
 const query=await fetch(base+first.status_url,{headers});assert.equal(query.status,200)
 assert.equal((await fetch(base+first.status_url,{headers:{Authorization:'Bearer '+'other-key-'.repeat(8)}})).status,404)
 const cancelled=await fetch(base+first.status_url,{method:'DELETE',headers});assert.equal(cancelled.status,200);assert.equal((await cancelled.json()).status,'cancelled')
 await stop();await launch()
 const resumed=await post();assert.equal(resumed.status,202);assert.equal((await resumed.json()).id,first.id)
 const state=await fetch(base+first.status_url,{headers});assert.equal((await state.json()).status,'cancelled')
 const second=await post('https://x.com/example/status/456',{'Idempotency-Key':'another-request'});assert.equal(second.status,202)
 const secondJob=await second.json();await fetch(base+secondJob.status_url,{method:'DELETE',headers})
 const limited=await post('https://x.com/example/status/789',{'Idempotency-Key':'third-request'});assert.equal(limited.status,429);assert.equal((await limited.json()).error.code,'QUOTA_EXCEEDED')
 console.log('PASS: real local Workflow admission, concurrent dedup, ownership, conflict, cancel, process restart and persistent quota')
}finally{if(child?.exitCode===null)await stop();await rm(dir,{recursive:true,force:true})}
