import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {combinedManifest,verifyPackage} from '../scripts/windows-update.mjs'
import {manifest} from '../scripts/build-update.mjs'

test('both installer types keep their exact targets and the matching Mac asset',()=>{
  const version='1.31.0'
  const mac=manifest(version,'YWJj')
  const signatures={'LightVid_1.31.0_x64-setup.exe':'exeSig','LightVid_1.31.0_x64.msi':'msiSig'}
  const result=combinedManifest(mac,{version},signatures)
  assert.deepEqual(result.platforms['darwin-aarch64'],mac.platforms['darwin-aarch64'])
  assert.deepEqual(Object.keys(mac.platforms),['darwin-aarch64'])
  const url='https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0_x64'
  assert.deepEqual(result.platforms['windows-x86_64-nsis'],{signature:'exeSig',url:url+'-setup.exe'})
  assert.deepEqual(result.platforms['windows-x86_64-msi'],{signature:'msiSig',url:url+'.msi'})
  assert.throws(()=>combinedManifest(mac,{version:'1.31.1'},signatures))
  assert.throws(()=>combinedManifest(mac,{version},{}))
})

test('release signing checks the app key, bytes, signed name and version',()=>{
  const name='update-test.app.tar.gz'
  const data=readFileSync('tests/fixtures/'+name)
  const sig=readFileSync('tests/fixtures/'+name+'.sig','utf8')
  verifyPackage(data,sig,'1.7.0',name)
  assert.throws(()=>verifyPackage(data,sig,'1.7.1',name))
  assert.throws(()=>verifyPackage(data,sig,'1.7.0','other.exe'))
  const wrong=Buffer.from(Buffer.from(sig,'base64').toString().replace('1.7.0','1.7.1')).toString('base64')
  assert.throws(()=>verifyPackage(data,wrong,'1.7.1',name))
  data[0]^=1
  assert.throws(()=>verifyPackage(data,sig,'1.7.0',name))
})
