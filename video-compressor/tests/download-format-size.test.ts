import assert from 'node:assert/strict'
import test from 'node:test'
import { downloadFormatSize } from '../src/lib/download-format-size'

test('format sizes prefer exact bytes and mark estimates', () => {
  assert.equal(downloadFormatSize({ filesize: 10 * 1024 ** 2, filesizeApprox: 20 * 1024 ** 2 }), '10.0 MB')
  assert.equal(downloadFormatSize({ filesizeApprox: 20 * 1024 ** 2 }), '≈ 20.0 MB')
  for (const filesize of [undefined, 0, -1, NaN, Infinity]) assert.equal(downloadFormatSize({ filesize }), '')
})
