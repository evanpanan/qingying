import test from 'node:test'
import assert from 'node:assert/strict'
import {numberedNotes} from '../scripts/release-notes.mjs'
import {releaseItems} from '../src/lib/release-notes.ts'
test('更新说明从同一清单生成编号，旧版段落也能分条展示',()=>{
 const items=['安装向导。','清理安装包。','编号说明。','保留历史。'];const notes=numberedNotes(items)
 assert.equal(notes,'1. 安装向导。\n2. 清理安装包。\n3. 编号说明。\n4. 保留历史。')
 assert.deepEqual(releaseItems(notes),items)
 assert.deepEqual(releaseItems('修复解析。新增文案。'),['修复解析。','新增文案。'])
 assert.throws(()=>numberedNotes([]))
})
