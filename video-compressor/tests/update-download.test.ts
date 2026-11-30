import test from 'node:test'
import assert from 'node:assert/strict'
import {downloadFreshUpdate} from '../src/lib/update-download'
test('下载前获取最新清单，不使用通知中的旧版本',async()=>{
 let refreshed=false
 await downloadFreshUpdate(async()=>{refreshed=true;return '1.23.0'},async version=>{assert(refreshed);assert.equal(version,'1.23.0')})
})
test('404 后刷新清单且只重试一次',async()=>{
 let checks=0;const downloads:string[]=[]
 await downloadFreshUpdate(async()=>++checks===1?'old':'latest',async version=>{downloads.push(version);if(version==='old')throw Error('Download request failed with status: 404 Not Found')})
 assert.deepEqual(downloads,['old','latest'])
 checks=0
 await assert.rejects(downloadFreshUpdate(async()=>++checks,async()=>{throw Error('status: 404 Not Found')}))
 assert.equal(checks,2)
})
test('签名错误或获取清单失败不自动重试、不使用旧包',async()=>{
 let checks=0,downloads=0
 await assert.rejects(downloadFreshUpdate(async()=>++checks,async()=>{downloads++;throw Error('signature verification failed')}),/signature/)
 assert.equal(checks,1);assert.equal(downloads,1)
 downloads=0
 await assert.rejects(downloadFreshUpdate(async()=>{throw Error('offline')},async()=>{downloads++}),/offline/)
 assert.equal(downloads,0)
})

test('实际网络异常只重试一次，主动停止不重试',async()=>{
 let attempts=0
 await downloadFreshUpdate(async()=>1,async()=>{if(++attempts===1)throw Error('request timed out')})
 assert.equal(attempts,2)
 attempts=0
 await assert.rejects(downloadFreshUpdate(async()=>1,async()=>{attempts++;throw Error('更新下载已停止')}))
 assert.equal(attempts,1)
})

import {updateDownloadMessage} from '../src/lib/update-download'
import {setRenderLocale,t} from '../src/i18n/core'
test('更新错误区分网络、签名、存储原因，中英文都可读',()=>{
 try{setRenderLocale('en');for(const error of ['signature verification failed','no space left on device','permission denied','error decoding response body','other']){const message=updateDownloadMessage(error);assert(!/[\u3400-\u9fff]/.test(t(message)),message)}assert.match(updateDownloadMessage('no space left on device'),/磁盘/);assert.match(updateDownloadMessage('error decoding response body'),/连接中断/)}finally{setRenderLocale('zh')}
})
