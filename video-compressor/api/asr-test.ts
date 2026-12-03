/** Temporary private setup route. Remove after the owner-only upload test. */
import {recognizeDeepSeek,SpeechError} from '../server/deepseek-asr'
const EXPIRES_AT = 1796313600000
export default async function handler(req:any,res:any){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex')
 const unique=process.env.VERCEL_URL
 // This project's unique deployment host is protected by Vercel Authentication.
 // Custom domains/aliases are rejected before reading audio or invoking the provider.
 if(process.env.VERCEL_ENV!=='production'||!unique?.endsWith('.vercel.app')||req.headers.host!==unique||Date.now()>EXPIRES_AT){res.status(404).end();return}
 if(req.method==='GET'){res.status(200).json({testOnly:true,accepts:'audio/wav'});return}
 if(req.method!=='POST'){res.status(405).end();return}
 if(req.headers['content-type']!=='audio/wav'){res.status(415).end();return}
 const size=Number(req.headers['content-length']);if(!Number.isSafeInteger(size)||size<44||size>3_840_128){res.status(413).end();return}
 try{
  let audio:Buffer
  if(Buffer.isBuffer(req.body))audio=req.body
  else{const parts:Buffer[]=[];let length=0;for await(const value of req){const part=Buffer.from(value);length+=part.length;if(length>size)throw new SpeechError('INVALID_AUDIO');parts.push(part)}audio=Buffer.concat(parts)}
  if(audio.length!==size)throw new SpeechError('INVALID_AUDIO')
  const started=Date.now(),result=await recognizeDeepSeek(audio,process.env.DEEPSEEK_API_KEY||'',AbortSignal.timeout(45000))
  res.status(200).json({ok:true,...result,elapsed_ms:Date.now()-started})
 }catch(error){res.status(502).json({ok:false,code:error instanceof SpeechError?error.code:'REQUEST_FAILED'})}
}
