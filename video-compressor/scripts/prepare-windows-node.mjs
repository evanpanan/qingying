import { createHash } from 'node:crypto'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

// Keep this pair in sync with setup-node. Do not reuse the macOS license.
export const nodeVersion = 'v22.24.0'
const licenseHash = 'c738ae413cf561f174e34f6961f8ca458aae2369a73640dda6234c629b98bcc4'

export async function verifiedLicense(version, local, { fetcher = fetch, sleep = delay, hash = licenseHash } = {}) {
  if (version !== nodeVersion) throw Error('Unexpected Windows Node.js version: ' + version)
  function verify(text) {
    const normalized = text.replaceAll('\r\n', '\n')
    return createHash('sha256').update(normalized).digest('hex') === hash ? normalized : null
  }
  const bundled = verify(local)
  if (bundled) return bundled

  for (let attempt = 1; attempt <= 3; attempt++) {
    let body
    try {
      const res = await fetcher(`https://raw.githubusercontent.com/nodejs/node/${version}/LICENSE`, {
        redirect: 'error', signal: AbortSignal.timeout(15000),
      })
      if (!res.ok) {
        await res.body?.cancel()
        throw Error('HTTP ' + res.status)
      }
      body = await res.text()
    } catch (error) {
      if (attempt === 3) throw error
      await sleep(1000 * attempt)
      continue
    }
    const license = verify(body)
    if (!license) throw Error('Node.js LICENSE SHA-256 mismatch')
    return license
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Expected Windows x64')
  const local = await readFile(join(dirname(process.execPath), 'LICENSE'), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
    return ''
  })
  const license = await verifiedLicense(process.version, local)
  await copyFile(process.execPath, 'src-tauri/binaries/node-x86_64-pc-windows-msvc.exe')
  await writeFile('NODE_LICENSE', license)
  console.log(`Node.js ${process.version}: LICENSE SHA-256 verified`)
}
