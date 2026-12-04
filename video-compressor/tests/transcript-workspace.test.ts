import assert from 'node:assert/strict'
import test from 'node:test'
import { saveTranscriptWorkspace, restoreTranscriptWorkspace, clearTranscriptWorkspace, type TranscriptWorkspace } from '../src/lib/transcript-workspace'

test('completed/edited text, timestamps, source, quality and active tab survive workspace restoration', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'window'), store = new Map<string,string>()
  Object.defineProperty(globalThis,'window',{configurable:true,value:{sessionStorage:{getItem:(key:string)=>store.get(key)??null,setItem:(key:string,value:string)=>store.set(key,value),removeItem:(key:string)=>store.delete(key)}}})
  const saved:TranscriptWorkspace={title:'牛的视频',result:{text:'原文',rows:[{start:0,end:2,text:'原文'}],srt:'real timing'},recordId:123,view:'transcript',language:'auto',partial:false,input:'分享 https://example.com/v',sourceUrl:'https://example.com/v',selected:1,outputFormat:'mp3',data:{type:'video',platformName:'抖音',formats:[{id:'720',label:'720p',ext:'mp4',url:'https://example.com/media'}]}}
  try {
    saveTranscriptWorkspace('download',saved)
    assert.deepEqual(restoreTranscriptWorkspace('download'),saved)
    const edited={...saved,result:{text:'校对后的完整文案',rows:[],srt:'',timing:'none' as const}}
    saveTranscriptWorkspace('download',edited)
    assert.equal(restoreTranscriptWorkspace('download')?.result?.text,'校对后的完整文案')
    assert.equal(restoreTranscriptWorkspace('download')?.recordId,123)
    saveTranscriptWorkspace('local',{...edited,partial:true})
    assert.equal(restoreTranscriptWorkspace('local')?.partial,true)
    clearTranscriptWorkspace('download')
    assert.equal(restoreTranscriptWorkspace('download'),null)
    assert.equal(restoreTranscriptWorkspace('local')?.result?.text,'校对后的完整文案')
    for(const value of ['invalid','null',JSON.stringify({version:2,value:saved}),JSON.stringify({version:1,value:{...saved,result:{text:'bad',rows:[null],srt:''}}})]) {
      store.set('lightvid:workspace:transcript:download',value)
      assert.equal(restoreTranscriptWorkspace('download'),null)
    }
    Object.defineProperty(globalThis,'window',{configurable:true,get(){throw Error('storage denied')}})
    assert.equal(restoreTranscriptWorkspace('download'),null)
    assert.doesNotThrow(()=>saveTranscriptWorkspace('download',saved))
  } finally {if(previous)Object.defineProperty(globalThis,'window',previous);else Reflect.deleteProperty(globalThis,'window')}
})
