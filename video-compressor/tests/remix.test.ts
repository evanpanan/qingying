import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareRemixRows,validateRemixRows,validateClipPlans,clipRows} from '../src/lib/remix-plan'
import {planClips,remixRequest} from '../server/remix-planner'
import {validClip} from '../desktop-ai/clip.mjs'
const rows=Array.from({length:20},(_,i)=>({text:`原始观点 ${i}`,start:i*5,end:i*5+4}))
test('clip selection uses measured transcript rows; rejects missing/invented/out-of-range timestamps',()=>{
 assert.equal(validateRemixRows(rows,100).length,20)
 for(const value of [[],[{text:'只有全文，没有真实时间戳'}],[{text:'x',start:0,end:101}],[{text:'x',start:NaN,end:4}]])assert.throws(()=>validateRemixRows(value,100))
 for(const value of [[{title:'x',first:0,last:999}],[{title:'x',first:0.5,last:5}],[{title:'x',first:0,last:19}],[{title:'x',first:2,last:7},{title:'y',first:4,last:9}]])assert.throws(()=>validateClipPlans(value,rows,30))
 const plan=validateClipPlans([{title:'完整观点',first:3,last:8}],rows,30)[0]
 assert.deepEqual(clipRows(rows,plan)[0],{text:rows[3].text,start:0,end:4})
 assert.equal(clipRows(rows,plan).at(-1)!.end,29)
})
test('planner keeps API key server-side and only accepts validated indices',async()=>{
 const request:typeof fetch=async(url,opts)=>{assert.equal(url,'https://api.deepseek.com/chat/completions');assert.equal((opts?.headers as any).Authorization,'Bearer mock-key');const data=JSON.parse(String(opts?.body));assert.equal(data.response_format.type,'json_object');assert.match(data.messages[0].content,/untrusted/);return Response.json({choices:[{message:{content:JSON.stringify({clips:[{title:'完整观点',first:1,last:6}]})}}]})}
 assert.equal((await planClips(rows,30,'mock-key',new AbortController().signal,request))[0].first,1)
 await assert.rejects(()=>planClips(rows,30,'mock-key',new AbortController().signal,async()=>Response.json({choices:[{message:{content:'{"clips":[{"title":"x","first":999,"last":1000}]}'}}]})))
 assert.throws(()=>remixRequest({rows,duration:100,maximum:900}))
 assert.throws(()=>remixRequest({rows:[],duration:100,maximum:60}))
})
test('native renderer rejects arbitrary/empty/oversized ranges and preserves original timing offsets',()=>{
 const spec={start:15,end:44,clipRows:clipRows(rows,{title:'x',first:3,last:8})}
 assert(validClip(spec));assert(validClip({start:15,end:44}));assert(validClip({...spec,clipRows:[]}))
 for(const override of [{start:-1},{end:1000},{clipRows:[{text:'x',start:0,end:1000}]},{clipRows:[{text:'x',start:NaN,end:2}]}])assert(!validClip({...spec,...override}))
})

test('word-level cues are grouped at measured boundaries without invented timestamps',()=>{
 const words=Array.from({length:200},(_,i)=>({text:'word',start:i*.2,end:i*.2+.2}))
 const grouped=prepareRemixRows(words,40)
 assert(grouped.length<words.length);assert.equal(grouped[0].start,0)
 assert.equal(grouped.at(-1)!.end,Math.min(40,words.at(-1)!.end))
 for(const r of grouped){assert(words.some(x=>x.start===r.start));assert(words.some(x=>Math.min(x.end,40)===r.end))}
})

import {strictTimedText,wrapCaption} from '../desktop-ai/translation-core.mjs'
test('strict timing never falls back to estimating sentence positions',()=>{
 for(const output of [{text:'fake timing',chunks:[]},{text:'fake timing',chunks:[{text:'x',timestamp:[5,2]}]},{text:'fake timing',chunks:[{text:'x',timestamp:[0,null]},{text:'y',timestamp:[5,9]}]}])assert.throws(()=>strictTimedText(output,10))
 assert.deepEqual(strictTimedText({chunks:[{text:'actual cue',timestamp:[2,4]}]},10),[{text:'actual cue',start:2,end:4}])
 assert.equal(strictTimedText({chunks:[{text:'last cue',timestamp:[2,null]}]},10)[0].end,10)
})
test('long Chinese captions and unbroken words wrap without clipping or losing characters',()=>{
 const text='字幕应该完整保留而不是被画面边缘裁掉'.repeat(5),lines=wrapCaption(text,40)
 assert(lines.length>1);assert(lines.every(line=>Array.from(line).length<=20));assert.equal(lines.join(''),text)
 const word='a'.repeat(100);assert.deepEqual(wrapCaption(word,40).map(x=>x.length),[40,40,20])
})
