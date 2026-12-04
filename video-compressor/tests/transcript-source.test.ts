import assert from 'node:assert/strict'
import test from 'node:test'
import { transcriptMedia } from '../src/lib/transcript-source'

test('transcription prefers independent audio, then smallest known video instead of assuming lowest resolution is smallest', () => {
  const formats = [{id:'720',label:'720p',url:'https://example.com/720',ext:'mp4',filesize:24}, {id:'540',label:'540p',url:'https://example.com/540',ext:'mp4',filesize:26}]
  assert.equal(transcriptMedia(formats)?.id,'720')
  assert.equal(transcriptMedia([...formats,{id:'audio',label:'audio',url:'https://example.com/audio',ext:'m4a',audioOnly:true}])?.id,'audio')
  assert.equal(transcriptMedia(formats.map(format=>({...format,filesize:undefined})))?.id,'540')
  assert.equal(transcriptMedia(),undefined)
  assert.equal(formats[0].id,'720')
})
