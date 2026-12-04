import assert from 'node:assert/strict'
import test from 'node:test'
import { assertPrerenderedPage } from '../scripts/prerender-check'

const preference='<label class="usage-preference"><input type="checkbox" role="switch"/></label>'
const privacy='<h1>Privacy</h1><p>PostHog</p><p>DeepSeek audio processing</p>'

test('privacy requires analytics and cloud audio disclosure and one preference switch', () => {
  const html=privacy+preference
  assert.doesNotThrow(()=>assertPrerenderedPage('/privacy',html))
  assert.throws(()=>assertPrerenderedPage('/privacy',html.replace('PostHog','other')),/analytics disclosure missing/)
  assert.throws(()=>assertPrerenderedPage('/privacy',html.replace('DeepSeek','other')),/cloud speech disclosure missing/)
  assert.throws(()=>assertPrerenderedPage('/privacy',privacy),/expected one analytics preference switch/)
  assert.throws(()=>assertPrerenderedPage('/privacy',html.replace('role="switch"','')+'<input role="switch">'),/expected one analytics preference switch/)
  assert.throws(()=>assertPrerenderedPage('/privacy',html+preference),/expected one analytics preference switch/)
  assert.throws(()=>assertPrerenderedPage('/privacy',html+'<details>help</details>'),/accordion returned/)
})

test('the analytics preference stays off the home and tool pages', () => {
  const html='<h1>Video</h1><textarea id="share-link"></textarea>'
  for(const path of ['/', '/video-downloader', '/video-to-text']){
    assert.doesNotThrow(()=>assertPrerenderedPage(path,html))
    assert.throws(()=>assertPrerenderedPage(path,html+preference),/analytics preference outside privacy page/)
  }
})
