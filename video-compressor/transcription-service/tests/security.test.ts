import test from 'node:test'
import assert from 'node:assert/strict'
import { authenticate, taskId, readTaskId, seal, unseal, sourceUrl, digest, limits } from '../server/security.js'
import { failure } from '../server/contracts.js'
process.env.LIGHTVID_TASK_SECRET='s'.repeat(48)
const old='a'.repeat(48),next='b'.repeat(48),list=[{id:'cheesecool',keys:[old,next]}]
test('server Bearer needs no Origin; rotation/revocation and disabled clients fail closed',()=>{
  assert.equal(authenticate(`Bearer ${old}`,list).id,'cheesecool')
  assert.equal(authenticate(`Bearer ${next}`,list).id,'cheesecool')
  assert.throws(()=>authenticate(`Bearer ${old}`,[{id:'cheesecool',keys:[next]}]))
  assert.throws(()=>authenticate(`Bearer ${next}`,[{...list[0],enabled:false}]))
  for(const header of [null,'Bearer short',`Basic ${old}`,`Bearer ${old}\n`])assert.throws(()=>authenticate(header,list))
})
test('task authorization binds stable client identity, not rotating key',()=>{
  const id=taskId('cheesecool','wrun_example')
  assert.equal(readTaskId('cheesecool',id),'wrun_example')
  assert.throws(()=>readTaskId('another-client',id))
  assert.throws(()=>readTaskId('cheesecool',id.slice(0,-1)+'!'))
})
test('journal stores ciphertext and opaque hashes; signed URLs and keys are absent',()=>{
  const value={url:'https://example.com/audio?signature=secret-value'},encrypted=seal(value)
  assert.deepEqual(unseal(encrypted),value)
  assert.ok(!encrypted.includes('secret-value'))
  assert.notEqual(digest('a','bc'),digest('ab','c'))
  assert.throws(()=>unseal(encrypted.slice(0,-4)+'AAAA'))
})
test('supported source validation preserves access tokens, removes tracking, blocks SSRF',()=>{
  assert.equal(sourceUrl('https://youtu.be/example?si=tracking'),'https://youtu.be/example')
  assert.equal(sourceUrl('https://www.xiaohongshu.com/explore/123?xsec_token=access&utm_source=x'),'https://www.xiaohongshu.com/explore/123?xsec_token=access')
  for(const url of ['http://x.com/test','https://x.com.evil.test/','https://user:pw@x.com/','https://127.0.0.1/','https://x.com:444/'])assert.throws(()=>sourceUrl(url))
})
test('quotas are bounded and provider failures never echo raw diagnostics',()=>{
  assert.deepEqual(limits({id:'x',keys:[old],jobsPerHour:999,maxDurationSeconds:99999}),{jobs:100,duration:7200})
  assert.equal(failure('https://signed.example/key=secret').code,'SERVICE_UNAVAILABLE')
  assert.equal(failure('BILLING_OUTCOME_UNKNOWN').retryable,false)
})
