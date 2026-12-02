import assert from 'node:assert/strict'
import test from 'node:test'
import { processingState } from '../src/lib/processing-state'
test('unknown preparation and parser work never invent percentages',()=>{
 for(const progress of [undefined,1,2,8,NaN])assert.equal(processingState('transcript','正在准备语音模型…',progress).value,undefined)
 assert.equal(processingState('parse','正在解析链接',65).value,undefined)
 assert.equal(processingState('transcript','正在识别语音…',8).value,undefined)
})
test('file progress stays separate from measured task progress in either language',()=>{
 assert.deepEqual(processingState('transcript','首次下载语音模型 46%',2),{stage:1,title:'正在准备语音模型',value:undefined,file:false})
 assert.equal(processingState('transcript','Downloading speech model 100%',32).value,undefined)
 assert.equal(processingState('transcript','正在识别语音…',72).value,72)
 assert.equal(processingState('transcript','Recognizing speech…',72).value,72)
 assert.equal(processingState('transcript','正在整理文案',100).value,99)
 assert.equal(processingState('transcript','正在整理文案',100).stage,2)
})
