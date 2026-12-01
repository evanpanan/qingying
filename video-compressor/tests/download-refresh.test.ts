import test from 'node:test'
import assert from 'node:assert/strict'
import {downloadWithRefresh} from '../src/lib/download-refresh'
import type {DownloadInput} from '../src/lib/download-queue'
const input:DownloadInput={sourceUrl:'https://x.com/owner/status/1',title:'original title',type:'video',mediaUrl:'https://media.example/expired',formatId:'720',ext:'mp4',native:false}
test('expired signed URL refreshes once and preserves selected media; a missing format never substitutes audio',async()=>{
 const calls:string[]=[];let refreshed=0
 const transfer=async(url:string)=>{calls.push(url);if(calls.length===1)throw Error('403 expired');return 'saved'}
 const data={type:'video' as const,platformName:'X',formats:[{id:'720',ext:'mp4',url:'https://media.example/new',label:'720p'},{id:'audio',ext:'mp4',url:'https://media.example/audio',label:'audio',audioOnly:true}]}
 assert.equal(await downloadWithRefresh(input,new AbortController().signal,transfer,async()=>data,()=>{refreshed++}),'saved')
 assert.deepEqual(calls,[input.mediaUrl,'https://media.example/new']);assert.equal(refreshed,1)
 let attempts=0
 await assert.rejects(downloadWithRefresh(input,new AbortController().signal,async()=>{attempts++;throw Error('403')},async()=>({...data,formats:data.formats.slice(1)}),()=>{}),/403/);assert.equal(attempts,1)
 attempts=0;await assert.rejects(downloadWithRefresh(input,new AbortController().signal,async()=>{attempts++;throw Error('403')},async()=>data,()=>{}),/403/);assert.equal(attempts,2)
})
test('cancellation and ordinary network errors do not parse or retry a source in the background',async()=>{
 let refreshes=0;const controller=new AbortController()
 const refresh=async()=>{refreshes++;return {type:'video' as const,platformName:'X'}}
 await assert.rejects(downloadWithRefresh(input,controller.signal,async()=>{throw Error('network disconnected')},refresh,()=>{}),/network/)
 await assert.rejects(downloadWithRefresh(input,controller.signal,async()=>{controller.abort();throw Error('403')},refresh,()=>{}))
 assert.equal(refreshes,0)
})
