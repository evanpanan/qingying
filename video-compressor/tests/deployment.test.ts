import assert from 'node:assert/strict'
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, truncateSync, symlinkSync } from 'node:fs'
import { matchesGlob, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { checkSource, checkOutput, productionEntries } from '../scripts/check-deployment.mjs'

const root = new URL('../', import.meta.url)
const config = JSON.parse(readFileSync(new URL('vercel.json', root), 'utf8'))

test('Python 函数排除安装包和前端文件，保留自有解析能力', () => {
  const exclusions = config.functions['api/extract.py'].excludeFiles
  assert.equal(typeof exclusions, 'string')
  for (const file of [
    'public/downloads/轻影_1.2.0_aarch64.dmg',
    'public/qingying-promo.mp4',
    'dist/downloads/轻影_1.2.0_aarch64.dmg',
    'dist/assets/index.js',
    'src/components/DownloadTool.tsx',
    'src-tauri/binaries/node-aarch64-apple-darwin',
    'node_modules/typescript/lib/typescript.js',
    '.venv/lib/python3.12/site-packages/test.py',
    'tests/test_extract.py',
    'transcription-service/node_modules/workflow/dist/index.js',
    'transcription-service/.vercel/output/functions/__server.func/index.mjs',
  ]) {
    assert(matchesGlob(file, exclusions), file)
  }
  for (const file of ['api/extract.py', 'lightvid_engine.py', 'requirements.txt']) {
    assert(!matchesGlob(file, exclusions), file)
    assert(existsSync(new URL(file, root)), file)
  }
})

test('函数排除规则不会删除网站静态安装包或引入全局忽略', () => {
  // Do not require a retired installer in sparse checkouts or after release cleanup.
  assert(existsSync(new URL('public/favicon.svg', root)))
  assert.equal(config.functions['api/extract.py'].maxDuration, 300)
  assert.equal(config.functions['api/proxy.ts'].maxDuration, 300)
  assert.equal(config.ignoreCommand, undefined)
})

test('当前生产入口与部署配置一致且没有临时配置', () => {
  assert.equal(checkSource(fileURLToPath(root)).length, productionEntries.length)
})

function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'lightvid-deployment-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const put = (path, content = '') => {
    const target = join(directory, path)
    mkdirSync(join(target, '..'), { recursive: true })
    writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content))
    return target
  }
  return { directory, put }
}

test('静态检查重现已删除入口、临时命令和新增 Python 无排除规则', t => {
  const { directory, put } = fixture(t)
  const copy = structuredClone(config)
  for (const entry of productionEntries) put(entry)
  put('package.json', { scripts: {} })
  put('vercel.json', copy)
  assert.doesNotThrow(() => checkSource(directory))
  copy.functions['api/youtube-check-west.py'] = { maxDuration: 60 }
  put('vercel.json', copy)
  assert.throws(() => checkSource(directory), /matches no API entry/)
  delete copy.functions['api/youtube-check-west.py']
  copy.functions['api/extract.py'].excludeFiles = '{tests/**,scripts/**}'
  put('vercel.json', copy)
  assert.throws(() => checkSource(directory), /missing exclusion for public/)
  put('vercel.json', config)
  put('api/probe.py')
  assert.throws(() => checkSource(directory), /Unreviewed API entry/)
  rmSync(join(directory, 'api/probe.py'))
  put('package.json', { scripts: { build: 'node scripts/copy-vercel-node.mjs && vite build' } })
  assert.throws(() => checkSource(directory), /Temporary deployment config/)
  put('package.json', { scripts: { build: 'node scripts/prepare-web-youtube.mjs && vite build' } })
  assert.throws(() => checkSource(directory), /Temporary deployment config/)
  put('package.json', { scripts: {} })
  copy.functions['api/extract.py'] = { ...config.functions['api/extract.py'], includeFiles: 'server/bin/node' }
  put('vercel.json', copy)
  assert.throws(() => checkSource(directory), /Temporary deployment config/)
})

function outputFixture(t) {
  const result = fixture(t)
  result.put('config.json', { version: 3 })
  for (const entry of productionEntries) {
    const name = entry.replace(/\.[^.]+$/, '.func')
    result.put(`functions/${name}/.vc-config.json`, { runtime: entry.endsWith('.py') ? 'python3.12' : 'nodejs24.x' })
    result.put(`functions/${name}/handler`, 'handler')
  }
  return result
}

test('产物检查统计未压缩字节，520.08 MB Python 包和超限 Node 包均失败', t => {
  const { directory, put } = outputFixture(t)
  assert.equal(checkOutput(directory).length, productionEntries.length)
  const large = put('functions/api/extract.func/large.bin')
  truncateSync(large, 520_080_000) // Sparse file: no 520 MB test download/allocation.
  assert.throws(() => checkOutput(directory), /Function size budget exceeded/)
  truncateSync(large, 0)
  const node = put('functions/api/proxy.func/large.bin')
  truncateSync(node, 250_000_001)
  assert.throws(() => checkOutput(directory), /Function size budget exceeded/)
})

test('缺失、不完整或额外函数产物不能伪装为构建通过', t => {
  const { directory } = fixture(t)
  assert.throws(() => checkOutput(directory), /ENOENT/)
  const built = outputFixture(t)
  rmSync(join(built.directory, 'functions/api/extract.func'), { recursive: true })
  assert.throws(() => checkOutput(built.directory), /Built function entries differ/)
  built.put('functions/api/extract.func/.vc-config.json', { runtime: 'python3.12' })
  built.put('functions/api/probe.func/.vc-config.json', { runtime: 'python3.12' })
  assert.throws(() => checkOutput(built.directory), /Built function entries differ/)
})

test('符号链接目标计入每个函数，循环链接直接失败', t => {
  const { directory, put } = outputFixture(t)
  const target = put('shared.bin')
  truncateSync(target, 520_080_000)
  const link = join(directory, 'functions/api/extract.func/shared.bin')
  symlinkSync(target, link)
  assert.throws(() => checkOutput(directory), /Function size budget exceeded/)
  rmSync(link)
  symlinkSync('.', join(directory, 'functions/api/extract.func/loop'))
  assert.throws(() => checkOutput(directory), /Symlink cycle/)
})

test('真实构建入口清除旧产物，CLI 缺失时失败而不复用旧包', t => {
  const { directory, put } = fixture(t)
  for (const entry of productionEntries) put(entry)
  put('vercel.json', config)
  put('package.json', { scripts: {} })
  const stale = put('.vercel/output/config.json', { version: 3 })
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/check-deployment-build.mjs', import.meta.url))], {
    cwd: directory, encoding: 'utf8', env: { ...process.env, PATH: join(directory, 'missing-cli') },
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Vercel CLI not found; real build NOT verified/)
  assert(!existsSync(stale))
})
