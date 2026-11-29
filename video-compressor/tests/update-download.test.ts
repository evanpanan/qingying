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
