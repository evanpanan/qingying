import assert from 'node:assert/strict'
import test from 'node:test'
import {chooseReference,finishVoice,isolateVoice,polishWav} from '../desktop-ai/voice-audio.mjs'

const rate=24000
const tone=(i:number,hz:number)=>Math.sin(i*2*Math.PI*hz/rate)
function rms(x:Float32Array){
 return Math.sqrt(x.reduce((sum,y)=>sum+y*y,0)/x.length)
}
test('attenuate persistent accompaniment while preserving moving centre speech and length',()=>{
 const dry=Float32Array.from({length:4*rate},(_,i)=>.3*tone(i,320+120*i/rate))
 const stereo=new Float32Array(dry.length*2)
 for(const [i,v] of dry.entries()){
  const mid=v+.12*tone(i,440),side=.1*tone(i,1000)
  stereo[2*i]=mid+side;stereo[2*i+1]=mid-side
 }
 const {samples}=isolateVoice(stereo)
 assert.equal(samples.length,dry.length)
 assert(rms(samples.map((v,i)=>v-dry[i]))<.04)
 assert(rms(samples)>.9*rms(dry))
 assert.throws(()=>isolateVoice(new Float32Array(rate)),/3 秒/)
})
test('choose intelligible later rows, reject silence and keep the matching transcript',()=>{
 const samples=Float32Array.from({length:18*rate},(_,i)=>i<4*rate?0:.1*tone(i,250))
 const noise=Float32Array.from({length:1800},(_,i)=>i<900?.6:0)
 const rows=[{start:0,end:4,text:'silent'},{start:4,end:10,text:'music'},
  {start:10,end:14,text:'clean'},{start:14,end:18,text:'speech'}]
 const result=chooseReference(rows,{samples,noise})
 assert.equal(result.transcript,'clean speech')
 assert(Math.abs(result.start-10)<.15&&result.end===18)
 assert.throws(()=>chooseReference(rows.slice(0,1),{samples,noise}),/清晰人声/)
 assert.equal(chooseReference([{start:0,end:16,text:'long'},...rows.slice(2)],{samples,noise}).transcript,'clean speech')
})
test('polish dynamic sibilance without shortening or muffling low speech',()=>{
 for(const hz of [300,8000]){
  const x=Float32Array.from({length:rate},(_,i)=>.3*tone(i,hz)),before=rms(x)
  const out=finishVoice(x)
  assert.equal(out.length,rate)
  assert.equal(Math.abs(out[0])+Math.abs(out.at(-1)!),0)
  assert(hz===300?rms(out)>.95*before:rms(out)<.8*before)
 }
 assert.throws(()=>polishWav(Buffer.from('bad')))
 assert.throws(()=>finishVoice(Float32Array.of(NaN)))
})
