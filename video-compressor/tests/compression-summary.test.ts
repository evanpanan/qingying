import test from 'node:test'
import assert from 'node:assert/strict'
import {compressionSummary} from '../src/lib/compression-summary'
test('savings count completed originals only; larger results remain negative rather than fake savings',()=>{
 const done={status:'done' as const,originalSize:100,compressedSize:80}
 assert.deepEqual(compressionSummary([done,{status:'pending',originalSize:1000,compressedSize:0},{status:'error',originalSize:700,compressedSize:0}]),{original:100,compressed:80,saved:20})
 assert.deepEqual(compressionSummary([{...done,compressedSize:120}]),{original:100,compressed:120,saved:-20})
 assert.deepEqual(compressionSummary([]),{original:0,compressed:0,saved:0})
})
