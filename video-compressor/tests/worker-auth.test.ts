import test from 'node:test'
import assert from 'node:assert/strict'
import { workerAuthorized } from '../server/worker-auth.js'
test('internal worker Bearer keys support rotation and revoke without Origin spoofing',()=>{
 const old='a'.repeat(48),next='b'.repeat(48)
 assert.equal(workerAuthorized(`Bearer ${old}`,JSON.stringify([old,next])),true)
 assert.equal(workerAuthorized(`Bearer ${old}`,JSON.stringify([next])),false)
 assert.equal(workerAuthorized(`Bearer ${next}`,JSON.stringify([next])),true)
 for(const raw of ['', '{}','invalid','["short"]'])assert.equal(workerAuthorized(`Bearer ${next}`,raw),false)
 assert.equal(workerAuthorized(`Basic ${next}`,JSON.stringify([next])),false)
})
