import assert from 'node:assert/strict'
import test from 'node:test'
import { downloadFormatSize, estimateMp3Bytes } from '../src/lib/download-format-size'

test('format sizes prefer exact bytes and mark estimates', () => {
  assert.equal(downloadFormatSize({ filesize: 10 * 1024 ** 2, filesizeApprox: 20 * 1024 ** 2 }), '10.0 MB')
  assert.equal(downloadFormatSize({ filesizeApprox: 20 * 1024 ** 2 }), '≈ 20.0 MB')
  for (const filesize of [undefined, 0, -1, NaN, Infinity]) assert.equal(downloadFormatSize({ filesize }), '')
})

test('MP3 estimate uses output bitrate and excludes invalid durations', () => {
  assert.equal(estimateMp3Bytes(171), 4104000)
  assert.equal(downloadFormatSize({filesizeApprox: estimateMp3Bytes(171)}), '≈ 3.9 MB')
  for (const seconds of [undefined, 0, -1, Infinity, NaN]) assert.equal(estimateMp3Bytes(seconds), undefined)
})
