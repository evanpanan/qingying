import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareMobileVideo,getPreparedVideo,clearPreparedVideos,canShareVideo,sharePreparedVideo,isMobileBrowser} from '../src/lib/mobile-save'

test('known media MIME wins over a misleading extension so phones receive a correctly named file',()=>{
 try{
  const webm=prepareMobileVideo(new Blob(['video'],{type:'video/webm'}),'video.mp4')!
  assert.equal(webm.file.type,'video/webm');assert.equal(webm.file.name,'video.webm')
  const mp4=prepareMobileVideo(new Blob(['video'],{type:'video/mp4'}),'video.mp4')!
  assert.equal(mp4.file.name,'video.mp4')
 }finally{clearPreparedVideos()}
})

test('mobile videos get proper MIME and stay available after sharing is cancelled',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 let calls=0
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'iPhone',platform:'iPhone',maxTouchPoints:1,canShare:({files}:{files:File[]})=>files[0].type==='video/mp4',share:()=>{calls++;return Promise.reject(new DOMException('cancel','AbortError'))}}})
 try{
  assert.equal(isMobileBrowser(),true)
  const value=prepareMobileVideo(new Blob(['video'],{type:'application/octet-stream'}),'视频.mp4')!
  assert.equal(value.file.type,'video/mp4');assert.equal(calls,0);assert.equal(canShareVideo(value),true)
  const promise=sharePreparedVideo(value.url);assert.equal(calls,1,'share is invoked synchronously in click activation')
  await assert.rejects(promise,{name:'AbortError'});assert.equal(getPreparedVideo(value.url),value)
  const second=prepareMobileVideo(new Blob(['2']),'2.mp4')!;const third=prepareMobileVideo(new Blob(['3']),'3.mp4')!
  assert.equal(getPreparedVideo(value.url),undefined);assert.ok(getPreparedVideo(second.url));assert.ok(getPreparedVideo(third.url))
  clearPreparedVideos();assert.equal(getPreparedVideo(third.url),undefined)
 }finally{clearPreparedVideos();if(original)Object.defineProperty(globalThis,'navigator',original);else Reflect.deleteProperty(globalThis,'navigator')}
})
test('unsupported sharing is detected and oversize videos use browser download fallback',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{}})
 try{const value=prepareMobileVideo(new Blob(['video']),'video.mp4')!;assert.equal(canShareVideo(value),false);assert.throws(()=>sharePreparedVideo(value.url),/不支持/);assert.equal(prepareMobileVideo({size:201*1024*1024} as Blob,'large.mp4'),undefined)}finally{clearPreparedVideos();if(original)Object.defineProperty(globalThis,'navigator',original);else Reflect.deleteProperty(globalThis,'navigator')}
})
