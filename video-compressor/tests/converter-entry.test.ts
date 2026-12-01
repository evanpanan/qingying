import test from 'node:test'
import assert from 'node:assert/strict'
import {converterEntryFormat} from '../src/lib/converter-entry'
import {FORMATS} from '../src/lib/media'

test('转换入口仅接受工具真实支持的输出格式，默认 MP4',()=>{
 assert.equal(converterEntryFormat(''),'mp4')
 assert.equal(converterEntryFormat('?format=MP3'),'mp3')
 for(const format of FORMATS)assert.equal(converterEntryFormat(`?format=${format.id}`),format.id)
 for(const value of ['flac','../../file','%3Cscript%3E','https://example.com',''])assert.equal(converterEntryFormat(`?format=${value}`),'mp4')
})
