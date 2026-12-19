import {createHash} from 'node:crypto'
import {createWriteStream} from 'node:fs'
import {readFile,rm,rename,mkdir} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Readable,Transform} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {setTimeout as delay} from 'node:timers/promises'

class DownloadError extends Error {
 constructor(message,retryable=false){super(message);this.retryable=retryable}
}
// Both mirrors must supply the same pinned bytes. Never accept a runtime-fetched
// checksum, a different build, or an unchecked archive after a source failure.
export async function downloadVerified(pin,destination,{fetcher=fetch,sleep=delay,timeoutMs=90000,log=console.warn}={}){
 if(!/^[a-f0-9]{64}$/.test(pin.sha256)||!Number.isSafeInteger(pin.size)||pin.size<1||pin.urls.length!==2||pin.urls.some(url=>new URL(url).protocol!=='https:'))throw Error('Invalid FFmpeg lock')
 await mkdir(dirname(destination),{recursive:true})
 const partial=destination+'.part'
 for(const url of pin.urls)for(let attempt=1;attempt<=3;attempt++){
  const signal=AbortSignal.timeout(timeoutMs)
  try{
   await rm(partial,{force:true})
   let response
   try{response=await fetcher(url,{signal})}catch{throw new DownloadError('network or timeout',true)}
   if(!response.ok){await response.body?.cancel().catch(()=>{});throw new DownloadError('HTTP '+response.status,[408,429,500,502,503,504].includes(response.status))}
   if(!response.body)throw new DownloadError('empty response',true)
   const hash=createHash('sha256');let size=0
   const verify=new Transform({transform(chunk,_encoding,callback){size+=chunk.length;if(size>pin.size)return callback(new DownloadError('archive exceeds pinned size'));hash.update(chunk);callback(null,chunk)}})
   try{await pipeline(Readable.fromWeb(response.body),verify,createWriteStream(partial,{flags:'wx'}),{signal})}catch(error){if(error instanceof DownloadError)throw error;throw new DownloadError('incomplete transfer or timeout',true)}
   if(size!==pin.size||hash.digest('hex')!==pin.sha256)throw new DownloadError('archive size or SHA-256 mismatch')
   await rename(partial,destination)
   return destination
  }catch(error){
   await rm(partial,{force:true})
   // No redirected/signed CDN URLs or untrusted response body enters logs.
   log(`FFmpeg ${new URL(url).hostname} attempt ${attempt}/3: ${error instanceof DownloadError?error.message:'local file operation failed'}`)
   if(!(error instanceof DownloadError))throw error
   if(!error.retryable||attempt===3)break
   await sleep(2000*attempt)
  }
 }
 throw Error('FFmpeg download failed: both pinned sources exhausted; no archive accepted')
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const pin=JSON.parse(await readFile(new URL('./windows-ffmpeg.lock.json',import.meta.url),'utf8'))
 if(!process.env.RUNNER_TEMP)throw Error('RUNNER_TEMP is required')
 await downloadVerified(pin,join(process.env.RUNNER_TEMP,'ffmpeg.zip'))
 console.log(`FFmpeg ${pin.version}: pinned size and SHA-256 verified`)
}
