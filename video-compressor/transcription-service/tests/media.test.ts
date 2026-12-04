import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCaptions } from '../server/media.js'
test('caption parser keeps real source cue times; invalid or absent cues produce no timestamps',()=>{
  assert.deepEqual(parseCaptions('WEBVTT\n\n00:00:01.100 --> 00:00:02.300\n你好','vtt'),[{start:1.1,end:2.3,text:'你好'}])
  assert.deepEqual(parseCaptions('plain transcript without timestamps','vtt'),[])
  assert.deepEqual(parseCaptions('{"events":[{"tStartMs":1000,"dDurationMs":2000,"segs":[{"utf8":"Hello"}]}]}','json3'),[{start:1,end:3,text:'Hello'}])
  assert.deepEqual(parseCaptions('1\n00:00:03,000 --> 00:00:01,000\nwrong','srt'),[])
})
