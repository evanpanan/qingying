import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

function validateConfig(config){
 if(config.host!=='www.lightvid.app'||!/^[a-f0-9]{32}$/.test(config.key))throw Error('Invalid owned-site configuration')
}
export function indexNowPayload(config,xml){
 validateConfig(config)
 const urls=[...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(match=>match[1])
 if(!urls.length||urls.length>10000)throw Error('Empty or oversized sitemap')
 for(const value of urls){const url=new URL(value);if(url.origin!=='https://'+config.host||url.username||url.password||url.search||url.hash||/^\/(?:api|downloads|assets)(?:\/|$)/.test(url.pathname))throw Error('Unexpected sitemap URL: '+value)}
 return {host:config.host,key:config.key,keyLocation:`https://${config.host}/${config.key}.txt`,urlList:[...new Set(urls)]}
}

export async function submitIndexNow(config,{request=fetch,dryRun=false}={}){
 validateConfig(config)
 const get=async url=>{const response=await request(url,{redirect:'error',signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error(`Site verification failed: ${response.status} ${url}`);return response.text()}
 const base='https://'+config.host
 const xml=await get(base+'/sitemap.xml')
 const payload=indexNowPayload(config,xml)
 if((await get(payload.keyLocation)).trim()!==config.key)throw Error('Published ownership file does not match')
 if(dryRun)return {dryRun:true,urls:payload.urlList.length}
 const response=await request('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(30000)})
 if(![200,202].includes(response.status))throw Error(`IndexNow rejected notification: ${response.status} ${(await response.text()).slice(0,300)}`)
 return {status:response.status,urls:payload.urlList.length,meaning:response.status===202?'received; ownership verification pending':'received; indexing is not guaranteed'}
}

export function isProductionWebsiteUpdate(event,mainSha,files){
 return ['Vercel','Vercel – qingying'].includes(event.context)&&event.state==='success'&&event.sha===mainSha&&files.some(file=>/^video-compressor\/(?:src\/|public\/|index\.html$|package(?:-lock)?\.json$|release-notes\.json$|vite\.config\.ts$|vercel\.json$|scripts\/(?:build-seo\.tsx|seo-server-entry\.tsx|indexnow))/.test(file.filename))
}
async function currentProductionEvent(request=fetch){
 const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH,'utf8'))
 if(!['Vercel','Vercel – qingying'].includes(event.context)||event.state!=='success')return false
 // A preview or a superseded deployment must never notify search engines.
 const headers={Accept:'application/vnd.github+json',Authorization:`Bearer ${process.env.GH_TOKEN}`}
 const get=async path=>{const response=await request('https://api.github.com/repos/evanpanan/qingying/'+path,{headers,signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('Cannot verify deployed main commit: '+response.status);return response.json()}
 const main=await get('git/ref/heads/main')
 if(main.object.sha!==event.sha)return false
 const commit=await get('commits/'+event.sha)
 return isProductionWebsiteUpdate(event,main.object.sha,commit.files??[])
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  if(process.argv.includes('--after-deploy')&&!await currentProductionEvent()){console.log('Skipped: no current production website update');process.exit(0)}
  const config=JSON.parse(await readFile(new URL('./indexnow-config.json',import.meta.url),'utf8'))
  console.log(JSON.stringify(await submitIndexNow(config,{dryRun:process.argv.includes('--dry-run')})))
 }catch(error){console.error(error.message);process.exitCode=1}
}
