import test from 'node:test'
import assert from 'node:assert/strict'
import {createUsageRecorder,type UsageEvent} from '../src/lib/usage-events'
import {mergeDownloadCounts,downloadSummary} from '../scripts/download-statistics.mjs'
test('feature completion is emitted once with bounded duration and no task data',()=>{const events:UsageEvent[]=[];let clock=100;const begin=createUsageRecorder(value=>events.push(value),()=>clock);const done=begin('transcribe_link');clock=430;done('success');done('failed');assert.equal(events.length,2);assert.deepEqual(events[1],{event:'功能完成',feature:'transcribe_link',outcome:'success',duration_ms:300})})
test('download statistics separate installers and updates and retain removed assets',()=>{const at='2026-11-29T00:00:00Z';const rows=[{tag_name:'v1.22.0',assets:[{id:1,name:'LightVid_1.22.0_aarch64.pkg',download_count:3},{id:2,name:'_1.22.0_aarch64.dmg',download_count:2},{id:3,name:'LightVid_1.22.0_aarch64.app.tar.gz',download_count:4},{id:4,name:'latest.json',download_count:90}]}];const first=mergeDownloadCounts(null,rows,at);assert.equal(first.assets.length,3);const next=mergeDownloadCounts(first,[{...rows[0],assets:[]}]);assert.equal(next.assets.length,3);assert(next.assets.every(a=>a.retired));assert.match(downloadSummary(next),/安装包下载 \*\*5\*\* 次/);assert.match(downloadSummary(next),/自动更新包请求 \*\*4\*\* 次/)})

test('Windows installer downloads are counted separately and archived without counting unknown binaries',()=>{
 const rows=mergeDownloadCounts(null,[{tag_name:'v1.31.0',assets:[
  {id:1,name:'LightVid_1.31.0_x64-setup.exe',download_count:7},
  {id:2,name:'LightVid_1.31.0_x64.msi',download_count:4},
  {id:3,name:'tool.exe',download_count:99}
 ]}])
 const saved=mergeDownloadCounts(rows,[])
 assert.equal(saved.assets.length,2)
 assert(saved.assets.every(a=>a.retired))
 assert.match(downloadSummary(saved),/安装包下载 \*\*11\*\* 次/)
 assert.match(downloadSummary(saved),/\| 1\.31\.0 \| 0 \| 0 \| 7 \| 4 \| 0 \|/)
})
