/** The installed clients share this URL. Tauri verifies signatures and signed versions. */
const releases='https://github.com/evanpanan/qingying/releases'
async function loadManifest(combined:boolean) {
 const file=combined?'latest-desktop.json':'latest.json'
 const response=await fetch(`${releases}/latest/download/${file}?check=${Date.now()}`,{
  headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(combined?9000:6000),
 })
 if(!response.ok)throw Error('upstream unavailable')
 const value=await response.json()
 const v=value.version
 if(typeof v!=='string'||!/^\d+\.\d+\.\d+$/.test(v))throw Error('invalid version')
 function asset(target:string,suffix:string){
  const entry=value.platforms?.[target]
  const url=`${releases}/download/v${v}/LightVid_${v}${suffix}`
  if(entry?.url!==url||typeof entry.signature!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(entry.signature))throw Error('invalid release')
  return {url,signature:entry.signature}
 }
 // Only expose the pinned target names. Never turn an unrecognized installer into an EXE update.
 const platforms={
  'darwin-aarch64':asset('darwin-aarch64','_aarch64.app.tar.gz'),
  ...(combined?{
   'windows-x86_64-nsis':asset('windows-x86_64-nsis','_x64-setup.exe'),
   'windows-x86_64-msi':asset('windows-x86_64-msi','_x64.msi'),
  }:{}),
 }
 return {version:v,notes:value.notes,pub_date:value.pub_date,platforms}
}

export default async function handler(req:any,res:any){
 res.setHeader('Cache-Control','no-store, max-age=0');res.setHeader('CDN-Cache-Control','no-store');res.setHeader('Access-Control-Allow-Origin','*')
 if(req.method!=='GET'){res.status(405).end();return}
 try{
  // A Mac release can go live before both Windows installers have passed acceptance.
  const manifest=await loadManifest(true).catch(()=>loadManifest(false))
  res.status(200).json(manifest)
 }catch{res.status(502).json({error:'暂时无法检查更新，请重试'})}
}
