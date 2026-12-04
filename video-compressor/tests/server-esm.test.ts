import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

test('compiled speech API imports under plain Node ESM without the tsx resolver', t => {
  const output = mkdtempSync(join(tmpdir(), 'lightvid-server-esm-'))
  t.after(() => rmSync(output, {recursive:true,force:true}))
  const root = fileURLToPath(new URL('../',import.meta.url))
  const compile = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc','--ignoreConfig','--module','nodenext','--target','es2023','--types','node','--outDir',output,'--rootDir','.','--skipLibCheck','api/transcribe.ts','server/deepseek-asr.ts'], {cwd:root,encoding:'utf8'})
  assert.equal(compile.status,0,compile.stdout+compile.stderr)
  writeFileSync(join(output,'package.json'),'{"type":"module"}')
  const load = spawnSync(process.execPath,['--input-type=module','--eval',`const m=await import(${JSON.stringify(new URL('file://' + join(output,'api/transcribe.js')).href)}); if(typeof m.default!=='function')process.exit(1)`],{encoding:'utf8'})
  assert.equal(load.status,0,load.stderr)
})
