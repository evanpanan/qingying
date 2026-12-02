import test from 'node:test'
import assert from 'node:assert/strict'
import {transcriptReporter} from '../src/lib/transcript-policy'
import {validateTranscriptLanguage,detectSpeechLanguage} from '../desktop-ai/translation-core.mjs'
test('自动识别先解码实际语言，不把留空语言当作英语',async()=>{
 const sample=new Float32Array(40*16000);let seen:any
 const asr={processor:async(pcm:Float32Array)=>{assert.equal(pcm.length,30*16000);return {input_features:'fixture'}},model:{generation_config:{decoder_start_token_id:50258,lang_to_id:{'<|zh|>':50260,'<|en|>':50259}},generate:async(options:any)=>{seen=options;return {tolist:()=>[[50258,50260n]]}}}}
 assert.equal(await detectSpeechLanguage(asr,sample),'zh');assert.deepEqual(seen.decoder_input_ids,[[50258]]);assert.equal(seen.max_new_tokens,1);assert.equal(seen.return_timestamps,false)
})
test('多文件准备和跨段回调不回退已完成音频进度，保留流式结果',()=>{
 const values:number[]=[],rows=[{text:'交易',start:0,end:1}];let seen:any
 const report=transcriptReporter((n,_text,r)=>{values.push(n);if(r)seen=r})
 for(const n of [1,30,2,8,60,8,95])report(n,'stage',n===60?rows:undefined)
 assert.deepEqual(values,[1,30,30,30,60,60,95]);assert.equal(seen,rows)
})
test('中文任务拒绝纯英文误识别，允许原文中的英文术语',()=>{
 assert.throws(()=>validateTranscriptLanguage([{text:'The essence of trading is waiting.'}],'chinese'),/中文不符/)
 assert.doesNotThrow(()=>validateTranscriptLanguage([{text:'交易要等关键点，观察 MACD'}],'chinese'))
 assert.doesNotThrow(()=>validateTranscriptLanguage([{text:'Hello'}],'english'))
})
