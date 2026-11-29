import test from 'node:test'
import assert from 'node:assert/strict'
import {storagePlan} from '../scripts/prune-release-storage.mjs'
function release(v:string){return {tag_name:'v'+v,draft:false,prerelease:false,assets:['latest.json',`LightVid_${v}_aarch64.app.tar.gz`,`LightVid_${v}_aarch64.app.tar.gz.sig`,`_${v}_aarch64.dmg`].map((name,i)=>({id:i+Number(v.split('.')[1])*100,name,size:4096}))}}
test('清理旧手动安装包时保留所有版本的更新包、签名和清单',()=>{const rows=[release('1.16.0'),release('1.15.0'),release('1.14.0')];rows[2].assets.push({id:99,name:'creator-notes.pdf',size:1024});const plan=storagePlan(rows,[{id:1,name:'LightVid-macOS-1.15.0',size_in_bytes:1e9},{id:2,name:'LightVid-macOS-1.16.0',size_in_bytes:1000},{id:3,name:'Other-project-build',size_in_bytes:1e9}],'v1.16.0');assert.deepEqual(plan.keep,['v1.16.0','v1.15.0']);assert.equal(plan.releaseAssets.length,1);assert(plan.releaseAssets.every(x=>x.name.endsWith('.dmg')));assert(plan.releaseAssets.every(x=>x.tag==='v1.14.0'));assert.deepEqual(plan.duplicateArtifacts.map(x=>x.id),[1]);assert.throws(()=>storagePlan([release('1.16.0')],[],'v1.16.0'));assert.throws(()=>storagePlan(rows,[],'v1.14.0'));rows[0].assets=[];assert.throws(()=>storagePlan(rows,[],'v1.16.0'))})

test('旧 PKG 可清理，更新包与签名不能清理',()=>{
 const rows=[release('1.23.0'),release('1.22.0'),release('1.21.0')]
 rows[2].assets.push({id:999,name:'LightVid_1.21.0_aarch64.pkg',size:4096})
 assert.deepEqual(storagePlan(rows,[],'v1.23.0').releaseAssets.map(x=>x.name),['_1.21.0_aarch64.dmg','LightVid_1.21.0_aarch64.pkg'])
})
