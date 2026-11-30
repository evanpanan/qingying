import test from 'node:test'
import assert from 'node:assert/strict'
import {sampleTransfer,transferStalled,byteLabel} from '../src/lib/transfer-status'
import {downloadProblem} from '../src/lib/download-problem'
import {setRenderLocale,t} from '../src/i18n/core'
test('速度从累计字节计算，百分比不变时新字节仍刷新活跃状态',()=>{
 let stats=sampleTransfer(undefined,{received:0,total:1000000,stage:'download'},0)
 for(let time=100;time<=1000;time+=100)stats=sampleTransfer(stats,{received:time*10,total:1000000,stage:'download'},time)
 assert.equal(stats.speed,10000);assert.equal(stats.lastByteAt,1000)
 assert(!transferStalled(stats,0,20999));assert(transferStalled(stats,0,21000))
 const repeat=sampleTransfer(stats,{received:10000,total:1000000,stage:'download'},5000)
 assert.equal(repeat.lastByteAt,1000)
 const reset=sampleTransfer(stats,{received:0,stage:'retrying'},30000)
 assert.equal(reset.speed,undefined);assert.equal(reset.total,undefined);assert(!transferStalled(reset,0,30001))
 const processing=sampleTransfer(stats,{received:0,stage:'processing'},30000)
 assert.equal(processing.received,10000);assert(!transferStalled(processing,0,100000))
 assert.equal(byteLabel(1024),'1 KB');assert.equal(byteLabel(1024**2),'1.0 MB')
})
test('失败原因分流到明确操作，并保留输入校验原话',()=>{
 const cases:[string,string][]=[['DRM protected','none'],['video deleted status 404','reparse'],['sign in with cookies','open-source'],['captcha required','open-source'],['georestricted country','open-source'],['HTTP 403 expired','reparse'],['429 too many requests','retry'],['network timed out','retry'],['Permission denied','retry'],['请粘贴包含链接的分享文案','none']]
 try{setRenderLocale('en');for(const [error,action] of cases){const problem=downloadProblem(error);assert.equal(problem.action,action);assert(!/[\u3400-\u9fff]/.test(t(problem.message)),problem.message)}}finally{setRenderLocale('zh')}
})
