import {fileURLToPath} from 'node:url'
const REPOSITORY='evanpanan/qingying',version=t=>/^v(\d+)\.(\d+)\.(\d+)$/.exec(t)?.slice(1).map(Number),compare=(a,b)=>{for(let i=0;i<3;i++){const n=a[i]-b[i];if(n)return n}return 0}
export function storagePlan(releases,artifacts,currentTag){
 if(!version(currentTag))throw Error('Current release tag must be explicit')
 const stable=releases.filter(r=>!r.draft&&!r.prerelease&&version(r.tag_name)),complete=stable.filter(r=>{const v=r.tag_name.slice(1),names=new Set(r.assets.map(a=>a.name));return names.has('latest.json')&&names.has(`LightVid_${v}_aarch64.app.tar.gz`)&&names.has(`LightVid_${v}_aarch64.app.tar.gz.sig`)&&r.assets.some(a=>/\.(dmg|pkg)$/.test(a.name)&&a.size>1024)})
 complete.sort((a,b)=>compare(version(b.tag_name),version(a.tag_name)))
 if(complete[0]?.tag_name!==currentTag||complete.length<2)throw Error('Refusing cleanup until current and rollback release assets are complete')
 // Keep signed updater payloads and manifests permanently: old open clients may still use them.
 const keep=complete.slice(0,2).map(r=>r.tag_name),releaseAssets=[]
 for(const release of stable){if(keep.includes(release.tag_name)||compare(version(release.tag_name),version(currentTag))>=0)continue;const v=release.tag_name.slice(1),managed=new Set([`LightVid_${v}_aarch64.pkg`,`轻影_${v}_aarch64.dmg`,`_${v}_aarch64.dmg`]);for(const asset of release.assets){if(managed.has(asset.name))releaseAssets.push({id:asset.id,name:asset.name,bytes:asset.size,tag:release.tag_name})}}
 const stableTags=new Set(stable.map(r=>r.tag_name)),duplicateArtifacts=artifacts.filter(a=>{const m=/^LightVid-macOS-(\d+\.\d+\.\d+)$/.exec(a.name);return m&&stableTags.has('v'+m[1])&&compare(version('v'+m[1]),version(currentTag))<=0&&a.size_in_bytes>50*1024*1024}).map(a=>({id:a.id,name:a.name,bytes:a.size_in_bytes}))
 return {repository:REPOSITORY,currentTag,keep,releaseAssets,duplicateArtifacts,bytes:releaseAssets.reduce((n,a)=>n+a.bytes,0)+duplicateArtifacts.reduce((n,a)=>n+a.bytes,0)}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.env.GITHUB_REPOSITORY!==REPOSITORY)throw Error('Cleanup is restricted to the LightVid repository')
 const token=process.env.GH_TOKEN;if(!token)throw Error('GitHub workflow token required');const currentTag=process.argv.find(x=>x.startsWith('--current='))?.slice(10),apply=process.argv.includes('--apply')
 async function api(path,method='GET'){const response=await fetch(`https://api.github.com/repos/${REPOSITORY}/${path}`,{method,headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});if(!response.ok)throw Error(`GitHub ${method} ${path}: ${response.status}`);return response.status===204?null:response.json()}
 async function pages(path,key){const rows=[];for(let page=1;page<=100;page++){const value=await api(`${path}?per_page=100&page=${page}`),items=key?value[key]:value;rows.push(...items);if(items.length<100)break}return rows}
 const plan=storagePlan(await pages('releases'),await pages('actions/artifacts','artifacts'),currentTag);console.log(JSON.stringify({...plan,apply},null,2));if(apply){let bytes=0,assets=0,artifacts=0;for(const item of plan.releaseAssets){await api(`releases/assets/${item.id}`,'DELETE');bytes+=item.bytes;assets++}for(const item of plan.duplicateArtifacts){await api(`actions/artifacts/${item.id}`,'DELETE');bytes+=item.bytes;artifacts++}console.log(`STORAGE CLEANUP COMPLETE: ${JSON.stringify({keep:plan.keep,assets,artifacts,bytes,gb:Number((bytes/1e9).toFixed(2))})}`)}
}
