import { rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { checkSource, checkOutput } from './check-deployment.mjs'

// Build only: never pulls production secrets, deploys, or promotes.
try {
  checkSource(process.cwd())
  rmSync('.vercel/output', { recursive: true, force: true })
  const build = spawnSync('vercel', ['build'], { stdio: 'inherit', shell: false })
  if (build.error?.code === 'ENOENT') throw new Error('Vercel CLI not found; real build NOT verified.')
  if (build.error) throw build.error
  if (build.status !== 0) throw new Error(`vercel build failed (${build.status ?? build.signal})`)
  console.log(JSON.stringify(checkOutput('.vercel/output'), null, 2))
  console.log('Real Vercel build and function size checks passed. Nothing deployed.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
