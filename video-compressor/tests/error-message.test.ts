import test from 'node:test'
import assert from 'node:assert/strict'
import {errorMessage} from '../src/lib/error-message.ts'
test('桌面字符串错误和浏览器 Error 都保留可见的错误原因',()=>{
 assert.equal(errorMessage('平台暂时拒绝访问'),'平台暂时拒绝访问')
 assert.equal(errorMessage(new Error('解析超时')),'解析超时')
 assert.equal(errorMessage(undefined,'解析失败'),'解析失败')
 assert.equal(errorMessage(''),'操作失败，请重试')
})
