// Release CI signs only the already approved installers. No private key enters the manifest.
import {createHash, createPublicKey, verify} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const config = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url)))
const updater = config.plugins.updater
const base = 'https://github.com/evanpanan/qingying/releases/download/v'
const decode = value => Buffer.from(value, 'base64')
const lines = value => decode(value).toString('utf8').trimEnd().split(/\r?\n/)

// Tauri's prehashed minisign format signs the BLAKE2b digest and the trusted comment.
// Check both against the installed app's public key before making an update discoverable.
export function verifyPackage(bytes, encoded, version, name) {
  const pub = decode(lines(updater.pubkey)[1])
  const [, packet, trusted, global] = lines(encoded)
  const sig = decode(packet)
  assert.equal(pub.length, 42)
  assert.equal(sig.length, 74)
  assert.equal(sig.toString('ascii',0,2), 'ED')
  assert(sig.subarray(2,10).equals(pub.subarray(2,10)), 'Unexpected signing key')
  const key = createPublicKey({key: {kty:'OKP', crv:'Ed25519', x:pub.subarray(10).toString('base64url')}, format:'jwk'})
  const signature = sig.subarray(10)
  assert(verify(null, createHash('blake2b512').update(bytes).digest(), key, signature), 'Invalid installer signature')
  assert(trusted.startsWith('trusted comment: '))
  const comment = trusted.slice('trusted comment: '.length)
  assert(verify(null, Buffer.concat([signature,Buffer.from(comment)]), key, decode(global)), 'Invalid signed metadata')
  const [,file,signedVersion] = comment.split('\t')
  assert.equal(file,'file:'+name)
  assert.equal(signedVersion,'version:'+version)
}

export function combinedManifest(mac, pin, signatures) {
  const v = pin.version
  assert(/^\d+\.\d+\.\d+$/.test(v) && v === mac.version, 'Versions must match')
  const darwin = mac.platforms['darwin-aarch64']
  assert(darwin.signature && darwin.url === base+v+'/LightVid_'+v+'_aarch64.app.tar.gz')
  const platforms = {'darwin-aarch64':darwin}
  for (const [kind, suffix] of [['nsis','-setup.exe'], ['msi','.msi']]) {
    const name = 'LightVid_'+v+'_x64'+suffix
    const signature = signatures[name]
    assert(signature, 'Missing signature for '+name)
    platforms['windows-x86_64-'+kind] = {signature,url:base+v+'/'+name}
  }
  return {...mac, platforms}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pin = JSON.parse(readFileSync(new URL('./windows-release.json',import.meta.url)))
  const mac = JSON.parse(readFileSync('latest.json'))
  assert.equal(config.version, pin.version)
  assert.equal(updater.requireSignedVersion, true)
  const v = pin.version
  const signatures = {}
  const signer = fileURLToPath(new URL('../node_modules/.bin/tauri',import.meta.url))
  for (const name of ['LightVid_'+v+'_x64-setup.exe','LightVid_'+v+'_x64.msi']) {
    const bytes = readFileSync(name)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),pin.approved[name.slice(-3)])
    if (process.argv[2] === '--sign' && !existsSync(name+'.sig')) {
      assert(process.env.TAURI_SIGNING_PRIVATE_KEY, 'Missing updater signing key')
      execFileSync(signer,['signer','sign','--app-version',v,join(process.cwd(),name)],{
        stdio:['ignore','ignore','inherit'],
        env:{...process.env,TAURI_SIGNING_PRIVATE_KEY_PASSWORD:process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD||''},
      })
    }
    const signature = readFileSync(name+'.sig','utf8').trim()
    verifyPackage(bytes,signature,v,name)
    signatures[name] = signature
    console.log('Verified signed package',name)
  }
  const manifest = combinedManifest(mac,pin,signatures)
  if (process.argv[2] === '--sign') writeFileSync('latest-desktop.json', JSON.stringify(manifest,null,2)+'\n', {flag:'wx'})
  else assert.deepEqual(JSON.parse(readFileSync('latest-desktop.json')),manifest)
}
