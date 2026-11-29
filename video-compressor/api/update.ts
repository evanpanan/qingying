/** An uncached update manifest; signatures are verified by the desktop updater. */
export default async function handler(req:any,res:any){
 res.setHeader('Cache-Control','no-store, max-age=0');res.setHeader('CDN-Cache-Control','no-store');res.setHeader('Access-Control-Allow-Origin','*')
 if(req.method!=='GET'){res.status(405).end();return}
 try{
  const response=await fetch(`https://github.com/evanpanan/qingying/releases/latest/download/latest.json?check=${Date.now()}`,{headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error('upstream unavailable')
  const value=await response.json(),asset=value.platforms?.['darwin-aarch64']
  if(!/^\d+\.\d+\.\d+$/.test(value.version)||!asset?.signature||asset.url!==`https://github.com/evanpanan/qingying/releases/download/v${value.version}/LightVid_${value.version}_aarch64.app.tar.gz`)throw Error('invalid release')
  res.status(200).json(value)
 }catch{res.status(502).json({error:'暂时无法检查更新，请重试'})}
}
