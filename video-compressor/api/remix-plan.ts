import {createHash} from 'node:crypto'
import {remixRequest,planClips} from '../server/remix-planner.js'
export const config={maxDuration:60}
const origins=new Set(['https://www.lightvid.app','https://lightvid.app','tauri://localhost','http://tauri.localhost','https://tauri.localhost'])
const quotas=new Map<string,{count:number;until:number}>()
const cache=new Map<string,{until:number;value:Awaited<ReturnType<typeof planClips>>}>()
const pending=new Map<string,Promise<Awaited<ReturnType<typeof planClips>>>>()
let active=0
export default async function handler(req:any,res:any){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Robots-Tag','noindex');res.setHeader('Vary','Origin')
 const origin=req.headers.origin
 if(!origins.has(origin))return res.status(403).json({ok:false,code:'ORIGIN_DENIED'})
 res.setHeader('Access-Control-Allow-Origin',origin)
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type')
 if(req.method==='OPTIONS')return res.status(204).end()
 if(req.method!=='POST')return res.status(405).end()
 if(!process.env.DEEPSEEK_API_KEY)return res.status(503).json({ok:false,code:'CONFIG_MISSING'})
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return res.status(415).json({ok:false,code:'INVALID_REQUEST'})
 // Bound actual parsed bytes as well as Content-Length; no arbitrary URLs, prompts or models.
 if(Number(req.headers['content-length'])>240_000||Buffer.byteLength(JSON.stringify(req.body??null))>240_000)return res.status(413).json({ok:false,code:'INVALID_REQUEST'})
 let input:ReturnType<typeof remixRequest>
 try{input=remixRequest(req.body)}catch{return res.status(400).json({ok:false,code:'INVALID_REQUEST'})}
 const now=Date.now()
 for(const [k,v]of quotas)if(v.until<now)quotas.delete(k)
 for(const [k,v]of cache)if(v.until<now)cache.delete(k)
 const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0]
 const caller=createHash('sha256').update(ip).digest('hex'),digest=createHash('sha256').update(caller+JSON.stringify(input)).digest('hex')
 const hit=cache.get(digest);if(hit)return res.status(200).json({ok:true,clips:hit.value})
 const existing=pending.get(digest);if(existing){try{return res.status(200).json({ok:true,clips:await existing})}catch{return res.status(502).json({ok:false,code:'PLANNER_UNAVAILABLE'})}}
 const usage=quotas.get(caller)??{count:0,until:now+3600_000}
 if(active>=4||usage.count>=30||quotas.size>=4096&&!quotas.has(caller)){res.setHeader('Retry-After','60');return res.status(429).json({ok:false,code:'SERVICE_BUSY'})}
 quotas.set(caller,{...usage,count:usage.count+1});active++
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),50_000)
 const stop=()=>{if(!res.writableEnded)controller.abort()};res.on('close',stop)
 const task=planClips(input.rows,input.maximum,process.env.DEEPSEEK_API_KEY,controller.signal);pending.set(digest,task)
 try{const value=await task;if(cache.size>=64)cache.delete(cache.keys().next().value!);cache.set(digest,{until:Date.now()+600_000,value});return res.status(200).json({ok:true,clips:value})}
 catch(e){const code=controller.signal.aborted?'TIMEOUT':e instanceof Error&&['PROVIDER_BALANCE_LOW','SERVICE_BUSY'].includes(e.message)?e.message:'PLANNER_UNAVAILABLE';if(!res.destroyed)return res.status(502).json({ok:false,code})}
 finally{active--;pending.delete(digest);clearTimeout(timer);res.off('close',stop)}
}
