import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { join, matchesGlob, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// New public endpoints require an explicit review, including temporary probes.
export const productionEntries = [
  'api/remix-plan.ts', 'api/transcribe.ts', 'api/analytics-config.ts', 'api/extract.py', 'api/parse.ts', 'api/proxy.ts', 'api/update.ts',
]
const excludedSamples = [
  'public/downloads/app.dmg', 'dist/assets/app.js', 'src/App.tsx',
  'src-tauri/binaries/node', 'node_modules/typescript/lib/typescript.js',
  '.venv/lib/site-packages/test.py', 'tests/test_extract.py',
  'scripts/check-deployment.mjs', 'api/__pycache__/extract.pyc',
]

function filesBelow(directory, ancestors = new Set()) {
  const real = realpathSync(directory)
  if (ancestors.has(real)) throw new Error(`Symlink cycle: ${directory}`)
  const next = new Set([...ancestors, real])
  return readdirSync(directory).sort().flatMap(name => {
    const path = join(directory, name)
    return statSync(path).isDirectory() ? filesBelow(path, next) : [path]
  })
}

export function checkSource(root) {
  const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'))
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const entries = filesBelow(join(root, 'api'))
    .map(path => relative(root, path).replaceAll('\\', '/'))
    .filter(path => /\.(?:py|[cm]?[jt]s)$/.test(path) && !path.endsWith('.d.ts'))
  const errors = []
  for (const entry of entries) {
    if (!productionEntries.includes(entry)) errors.push(`Unreviewed API entry: ${entry}`)
  }
  for (const entry of productionEntries) {
    if (!entries.includes(entry)) errors.push(`Missing production entry: ${entry}`)
  }
  for (const pattern of Object.keys(config.functions ?? {})) {
    if (!entries.some(entry => matchesGlob(entry, pattern))) {
      errors.push(`functions pattern matches no API entry: ${pattern}`)
    }
  }
  for (const entry of entries.filter(path => path.endsWith('.py'))) {
    const rules = Object.entries(config.functions ?? {})
      .filter(([pattern]) => matchesGlob(entry, pattern))
      .map(([, rule]) => rule.excludeFiles).filter(value => typeof value === 'string')
    for (const sample of excludedSamples) {
      if (!rules.some(pattern => matchesGlob(sample, pattern))) {
        errors.push(`${entry}: missing exclusion for ${sample}`)
      }
    }
  }
  // Check config values AND command names; do not scan historical docs/test fixtures.
  const temporary = /youtube-check(?:-[\w-]+)?|youtube-captae-check|asr-(?:test|smoke)|copy-vercel-node|prepare-web-youtube|server\/bin\/node|(?:^|[/_-])(?:probe|diagnostic|smoke)(?:[/_.-]|$)/i
  function inspect(value, location) {
    if (typeof value === 'string' && temporary.test(value)) errors.push(`Temporary deployment config: ${location}`)
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        inspect(key, `${location}.${key}`)
        inspect(child, `${location}.${key}`)
      }
    }
  }
  inspect(config, 'vercel.json')
  inspect(pkg.scripts, 'package.json.scripts')
  if (errors.length) throw new Error(errors.join('\n'))
  return entries
}

function functionDirectories(directory, ancestors = new Set()) {
  const real = realpathSync(directory)
  if (ancestors.has(real)) throw new Error(`Symlink cycle: ${directory}`)
  const next = new Set([...ancestors, real])
  return readdirSync(directory).sort().flatMap(name => {
    const path = join(directory, name)
    if (!statSync(path).isDirectory()) return []
    return name.endsWith('.func') ? [path] : functionDirectories(path, next)
  })
}

export function checkOutput(output) {
  // Never substitute source/dist size or silently pass an absent build output.
  const config = JSON.parse(readFileSync(join(output, 'config.json'), 'utf8'))
  if (config.version !== 3) throw new Error('Expected Vercel Build Output API version 3')
  const directory = join(output, 'functions')
  const functions = functionDirectories(directory)
  if (!functions.length) throw new Error('No built functions; run vercel build first')
  const reports = functions.map(path => {
    const name = relative(directory, path).replaceAll('\\', '/')
    const { runtime } = JSON.parse(readFileSync(join(path, '.vc-config.json'), 'utf8'))
    // Decimal MB, deliberately below platform limits (Python 500 MB, Node 250 MB).
    const budget = /^python/.test(runtime) ? 480_000_000
      : /^(?:nodejs|bun)/.test(runtime) ? 230_000_000 : null
    if (!budget) throw new Error(`Unsupported function runtime: ${name} (${runtime})`)
    const files = filesBelow(path).map(file => ({ path: relative(path, file), bytes: statSync(file).size }))
    return { name, runtime, budget, bytes: files.reduce((sum, file) => sum + file.bytes, 0),
      largest: files.sort((a, b) => b.bytes - a.bytes).slice(0, 5) }
  })
  const expected = productionEntries.map(entry => entry.replace(/\.[^.]+$/, '.func'))
  const names = reports.map(report => report.name)
  if (expected.some(name => !names.includes(name)) || names.some(name => !expected.includes(name))) {
    throw new Error(`Built function entries differ: expected ${expected.join(', ')}; got ${names.join(', ')}`)
  }
  const oversized = reports.filter(report => report.bytes > report.budget)
  if (oversized.length) throw new Error(`Function size budget exceeded:\n${JSON.stringify(oversized, null, 2)}`)
  return reports
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    if (!args.length) {
      const entries = checkSource(process.cwd())
      console.log(`Static deployment checks passed (${entries.length} API entries); bundle size NOT checked.`)
    } else if (args.length === 2 && args[0] === '--output') {
      console.log(JSON.stringify(checkOutput(resolve(args[1])), null, 2))
      console.log('Built function size checks passed (uncompressed bytes, including symlink targets).')
    } else throw new Error('Usage: node scripts/check-deployment.mjs [--output .vercel/output]')
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
