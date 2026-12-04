import assert from 'node:assert/strict'
import test from 'node:test'
import { assertPrerenderedPage } from '../scripts/prerender-check'

test('privacy requires analytics and cloud audio disclosure, without restoring a removed preference switch', () => {
  const html='<h1>Privacy</h1><p>PostHog</p><p>DeepSeek audio processing</p>'
  assert.doesNotThrow(()=>assertPrerenderedPage('/privacy',html))
  assert.throws(()=>assertPrerenderedPage('/privacy',html.replace('DeepSeek','other')),/cloud speech disclosure missing/)
  assert.throws(()=>assertPrerenderedPage('/privacy',html+'<label class="usage-preference">switch</label>'),/removed analytics preference returned/)
  assert.throws(()=>assertPrerenderedPage('/privacy',html+'<details>help</details>'),/accordion returned/)
})
