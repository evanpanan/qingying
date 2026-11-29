import test from 'node:test'
import assert from 'node:assert/strict'
import {errorMessage} from '../src/lib/error-message.ts'
test('桌面字符串错误和浏览器 Error 都保留可见的错误原因',()=>{
 assert.equal(errorMessage('平台暂时拒绝访问'),'平台暂时拒绝访问')
 assert.equal(errorMessage(new Error('解析超时')),'解析超时')
 assert.equal(errorMessage(undefined,'解析失败'),'解析失败')
 assert.equal(errorMessage(''),'操作失败，请重试')
})
test('浏览器网络错误使用用户能理解的中文，保留其他具体原因',()=>{
 for(const message of ['Load failed','Failed to fetch','TypeError: Failed to fetch','NetworkError when attempting to fetch resource.'])assert.equal(errorMessage(new Error(message)),'网络连接失败，请检查网络后重试')
 assert.equal(errorMessage('此作品需要登录'),'此作品需要登录')
})
