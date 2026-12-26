import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { nodeVersion, verifiedLicense } from '../scripts/prepare-windows-node.mjs'

const sample = 'Node.js license fixture\n'
const hash = createHash('sha256').update(sample).digest('hex')
const sleep = async () => {}

test('Windows uses the matching local Node license offline and rejects a runtime mismatch', async () => {
  const options = { hash, fetcher: async () => assert.fail('unexpected request') }
  assert.equal(await verifiedLicense(nodeVersion, sample.replace('\n', '\r\n'), options), sample)
  await assert.rejects(verifiedLicense('v0.0.0', sample, options), /version/)
})

test('missing or stale local license uses only the pinned upstream tag and retries transient failures', async () => {
  let calls = 0
  const result = await verifiedLicense(nodeVersion, 'outdated', { hash, sleep, fetcher: async (url: string) => {
    assert.equal(url, 'https://raw.githubusercontent.com/nodejs/node/' + nodeVersion + '/LICENSE')
    return ++calls === 1 ? new Response('', { status: 503 }) : new Response(sample)
  } })
  assert.equal(result, sample)
  assert.equal(calls, 2)
})

test('Windows stops on an invalid license or a persistent outage', async () => {
  await assert.rejects(verifiedLicense(nodeVersion, '', { sleep, fetcher: async () => new Response('<html>error</html>') }), /SHA-256/)
  let calls = 0
  await assert.rejects(verifiedLicense(nodeVersion, '', { sleep, fetcher: async () => { calls++; throw Error('offline') } }), /offline/)
  assert.equal(calls, 3)
})

test('Windows checks the Node license before building both installers', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/desktop-windows.yml', import.meta.url), 'utf8')
  assert(workflow.includes(`node-version: '${nodeVersion.slice(1)}'`))
  assert.match(workflow, /node scripts\/prepare-windows-node\.mjs\s+if \(\$LASTEXITCODE -ne 0\)[\s\S]+tauri:build -- --bundles nsis,msi/)
  assert.doesNotMatch(workflow, /nodejs\.org\/dist\/.*LICENSE/)
})

test('Windows MSI supports the Chinese product name and both installers are required before upload', () => {
  const config = JSON.parse(readFileSync(new URL('../src-tauri/tauri.windows.conf.json', import.meta.url), 'utf8'))
  assert.equal(config.bundle.windows.wix.language, 'zh-CN')
  const workflow = readFileSync(new URL('../../.github/workflows/desktop-windows.yml', import.meta.url), 'utf8')
  const checks = workflow.split('      - uses: actions/upload-artifact@v4')[0]
  assert(checks.includes("'nsis/*.exe', 'msi/*.msi'"))
  assert(checks.includes('$files[0].Length -eq 0'))
})
