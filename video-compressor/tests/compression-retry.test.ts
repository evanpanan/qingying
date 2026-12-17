import test from 'node:test'
import assert from 'node:assert/strict'
import {needsCompression} from '../src/lib/compression-retry'
const initial={quality:'standard',resolution:'original',outputFormat:'mp4'} as const

test('completed files become eligible only when an output setting changes, including switching back after a second run',()=>{
 const item={status:'done',completedSettings:{...initial}} as const
 assert(!needsCompression(item,{...initial}))
 for(const changed of [{...initial,quality:'high' as const},{...initial,resolution:'720p' as const}]){
  assert(needsCompression(item,changed))
  assert(!needsCompression({status:'done',completedSettings:changed},changed))
  assert(needsCompression({status:'done',completedSettings:changed},initial))
 }
})
test('mixed batches keep unchanged completed files out while retaining pending/error work',()=>{
 const jobs=[{status:'done',completedSettings:initial},{status:'pending'},{status:'error'},{status:'processing'}] as const
 assert.deepEqual(jobs.map(j=>needsCompression(j,initial)),[false,true,true,false])
})
