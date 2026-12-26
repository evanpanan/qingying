import {writeFile,appendFile,mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const REPO='evanpanan/qingying',ASSET='download-statistics.json'
export function mergeDownloadCounts(previous,releases,at=new Date().toISOString()){
 const assets=new Map((previous?.assets||[]).filter(a=>Number.isSafeInteger(a.id)&&a.downloads>=0&&['pkg','dmg','exe','msi','update'].includes(a.kind)).map(a=>[a.id,{...a,retired:true}]))
 for(const release of releases){if(release.draft||release.prerelease||!/^v\d+\.\d+\.\d+$/.test(release.tag_name))continue;for(const asset of release.assets||[]){const v=release.tag_name.slice(1),kind=asset.name===`LightVid_${v}_x64-setup.exe`?'exe':asset.name===`LightVid_${v}_x64.msi`?'msi':asset.name===`LightVid_${v}_aarch64.pkg`?'pkg':[`_${v}_aarch64.dmg`,`轻影_${v}_aarch64.dmg`].includes(asset.name)?'dmg':asset.name===`LightVid_${v}_aarch64.app.tar.gz`?'update':null;if(!kind||!Number.isSafeInteger(asset.id))continue;const before=assets.get(asset.id);assets.set(asset.id,{id:asset.id,version:v,kind,downloads:Math.max(before?.downloads||0,Number(asset.download_count)||0),retired:false})}}
 const rows=[...assets.values()].sort((a,b)=>b.version.localeCompare(a.version,undefined,{numeric:true})||a.kind.localeCompare(b.kind))
 return {schema:1,updated_at:at,coverage_started_at:previous?.coverage_started_at||at,notice:'GitHub 附件下载计数，不代表独立用户、安装成功或完整下载；已清理且未留快照的旧版本无法补回。',assets:rows}
}
export function downloadSummary(snapshot){const groups=new Map();for(const a of snapshot.assets){const row=groups.get(a.version)||{pkg:0,dmg:0,exe:0,msi:0,update:0};row[a.kind]+=a.downloads;groups.set(a.version,row)}const totals=[...groups.values()].reduce((all,row)=>({pkg:all.pkg+row.pkg,dmg:all.dmg+row.dmg,exe:all.exe+row.exe,msi:all.msi+row.msi,update:all.update+row.update}),{pkg:0,dmg:0,exe:0,msi:0,update:0});return `## 轻影桌面版下载统计\n\n更新时间：${snapshot.updated_at}\n\n安装包下载 **${totals.pkg+totals.dmg+totals.exe+totals.msi}** 次；自动更新包请求 **${totals.update}** 次。\n\n| 版本 | PKG 安装包 | DMG 安装包 | Windows EXE | Windows MSI | 自动更新包 |\n| --- | ---: | ---: | ---: | ---: | ---: |\n${[...groups].map(([v,n])=>`| ${v} | ${n.pkg} | ${n.dmg} | ${n.exe} | ${n.msi} | ${n.update} |`).join('\n')}\n\n${snapshot.notice}\n\n功能使用统计请在 PostHog 中查看，未安装统计版本的客户端无法回补。\n`}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const publish=process.argv.includes('--publish'),token=process.env.GH_TOKEN
 if(publish&&(process.env.GITHUB_REPOSITORY!==REPO||!token))throw Error('Publishing requires the LightVid workflow token')
 async function api(path){const r=await fetch(`https://api.github.com/repos/${REPO}/${path}`,{headers:{Accept:'application/vnd.github+json',...(token?{Authorization:`Bearer ${token}`}:{})},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(`GitHub statistics HTTP ${r.status}`);return r.json()}
 const releases=[];for(let page=1;page<=100;page++){const rows=await api(`releases?per_page=100&page=${page}`);releases.push(...rows);if(rows.length<100)break}
 const latest=await api('releases/latest');const snapshots=releases.map(r=>(r.assets||[]).find(a=>a.name===ASSET)).filter(Boolean)
 let previous=null
 if(snapshots.length){const asset=snapshots[0];if(!asset.browser_download_url.startsWith(`https://github.com/${REPO}/releases/download/`))throw Error('Invalid snapshot source');const r=await fetch(asset.browser_download_url,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Cannot preserve the previous download snapshot');previous=await r.json();if(previous.schema!==1||!Array.isArray(previous.assets))throw Error('Invalid statistics snapshot')}
 const value=mergeDownloadCounts(previous,releases),summary=downloadSummary(value)
 console.log(summary);if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,summary)
 if(publish){const dir=await mkdtemp(join(tmpdir(),'lightvid-stats-'));try{const path=join(dir,ASSET);await writeFile(path,JSON.stringify(value,null,2)+'\n');const result=spawnSync('gh',['release','upload',latest.tag_name,path,'--clobber','--repo',REPO],{stdio:'inherit'});if(result.status!==0)throw Error('Statistics snapshot upload failed')}finally{await rm(dir,{recursive:true,force:true})}}
}
