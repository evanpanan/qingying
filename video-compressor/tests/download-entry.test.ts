import test from 'node:test'
import assert from 'node:assert/strict'
import {downloadEntry} from '../src/lib/download-entry'
test('CheeseCool handoff preserves a work link including access parameters without starting work',()=>{
 const source='https://www.xiaohongshu.com/explore/123?xsec_token=keep&xsec_source=pc'
 assert.equal(downloadEntry('?from=cheesecool&url='+encodeURIComponent(source)),source)
 assert.equal(downloadEntry('?url='+encodeURIComponent(source)),'')
 for(const source of ['javascript:alert(1)','https://localhost/private','https://user:pw@example.com/','https://127.0.0.1/a'])assert.equal(downloadEntry('?from=cheesecool&url='+encodeURIComponent(source)),'')
})
