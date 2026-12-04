import { start, getHookByToken, getRun } from 'workflow/api'
import { transcription, quotaSlot } from '../workflows/transcription.js'
import { authenticate, taskId, readTaskId, digest, seal, sourceUrl, limits, type Client } from './security.js'
import { ApiError, failure, queued, type Snapshot } from './contracts.js'
const requestLimits = new Map<string,{count:number;until:number}>()
function limitRequests(client:Client){
  const now=Date.now(),quota=requestLimits.get(client.id)
  if(!quota || quota.until<=now){requestLimits.set(client.id,{count:1,until:now+60_000});return}
  if(++quota.count>120)throw new ApiError('RATE_LIMITED',429)
}
const headers = { 'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex', 'Content-Type':'application/json', 'X-Content-Type-Options':'nosniff' }
const response = (body:unknown,status=200,extra:Record<string,string>={}) => new Response(JSON.stringify(body),{status,headers:{...headers,...extra}})
function missing(error: unknown) { return (error as any)?.name === 'HookNotFoundError' || (error as any)?.status === 404 || (error as any)?.statusCode === 404 }
async function lookup(token:string) {
  try {return await getHookByToken(token)} catch(e) {if(missing(e))return null;throw e}
}
async function reserve(client:Client) {
  const hour=Math.floor(Date.now()/3600_000)
  for(let i=0;i<limits(client).jobs;i++) {
    try {await start(quotaSlot,[],{hook:{token:digest('quota',client.id,String(hour),String(i)),minRetention:'2 hours'}});return}
    catch(e) {if((e as any)?.name==='HookConflictError')continue;throw e}
  }
  throw new ApiError('QUOTA_EXCEEDED',429)
}
async function requestBody(req:Request) {
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new ApiError('INVALID_REQUEST',415)
  const reader=req.body?.getReader();if(!reader)throw new ApiError('INVALID_REQUEST')
  let text='',size=0;const decoder=new TextDecoder()
  try {while(true){const item=await reader.read();if(item.done)break;size+=item.value.length;if(size>16_384)throw new ApiError('INVALID_REQUEST',413);text+=decoder.decode(item.value,{stream:true})}}
  finally {await reader.cancel().catch(()=>{});reader.releaseLock()}
  try {const value=JSON.parse(text);if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>k!=='url'))throw Error();return value}
  catch {throw new ApiError('INVALID_REQUEST')}
}
export async function latest(run:ReturnType<typeof getRun>):Promise<Snapshot> {
  const stream=run.getReadable<Snapshot>(),tail=await stream.getTailIndex()
  if(tail<0)return queued()
  const reader=run.getReadable<Snapshot>({startIndex:tail}).getReader()
  try {const item=await reader.read();return item.value || queued()}
  finally {await reader.cancel().catch(()=>{});reader.releaseLock()}
}
export async function handle(req:Request) {
  try {
    // Only the stable production host serves client APIs. Historical deployment
    // URLs must not retain access with revoked keys from their old environment.
    if (process.env.VERCEL && req.headers.get('host') !== 'lightvid-transcription-evans-projects-bcce81c7.vercel.app') throw new ApiError('NOT_FOUND',404)
    const client=authenticate(req.headers.get('authorization'))
    limitRequests(client)
    const path=new URL(req.url).pathname.replace(/\/$/,'')
    const id=path.slice('/api/v1/transcriptions'.length).replace(/^\//,'')
    if(!id) {
      if(req.method!=='POST')return response({error:failure('INVALID_REQUEST')},405,{'Allow':'POST'})
      const body=await requestBody(req),url=sourceUrl(body.url),limit=limits(client)
      const key=req.headers.get('idempotency-key')
      if(key && !/^[\x21-\x7e]{1,128}$/.test(key))throw new ApiError('INVALID_REQUEST')
      const requestHash=digest('request','v1',url,String(limit.duration))
      const token=digest('idempotency','v1',client.id,key || requestHash)
      const existing=await lookup(token)
      let runId:string, reused=false
      if(existing) {
        if((await existing.metadata as any)?.requestHash!==requestHash)throw new ApiError('IDEMPOTENCY_CONFLICT',409)
        runId=existing.runId;reused=true
      } else {
        await reserve(client)
        try {runId=(await start(transcription,[seal({url}),limit.duration],{hook:{token,minRetention:'24 hours',metadata:{requestHash}}})).runId}
        catch(e) {
          if((e as any)?.name!=='HookConflictError')throw e
          const admitted=await lookup(token)
          if(!admitted || (await admitted.metadata as any)?.requestHash!==requestHash)throw new ApiError('IDEMPOTENCY_CONFLICT',409)
          runId=admitted.runId;reused=true
        }
      }
      const task=taskId(client.id,runId)
      return response({id:task,status_url:`/api/v1/transcriptions/${task}`,reused,idempotency_window_seconds:86400},202,{'Location':`/api/v1/transcriptions/${task}`,'Retry-After':'3'})
    }
    const run=getRun(readTaskId(client.id,id))
    if(!await run.exists)throw new ApiError('NOT_FOUND',404)
    if(req.method==='DELETE') {
      const status=await run.status
      if(!['completed','failed','cancelled'].includes(status))await run.cancel()
      const state=await inspect(run)
      return response({id,...state})
    }
    if(req.method!=='GET')return response({error:failure('INVALID_REQUEST')},405,{'Allow':'GET, DELETE'})
    return response({id,...await inspect(run)},200,{'Retry-After':'3'})
  } catch(e) {
    const error=e instanceof ApiError?e:new ApiError('SERVICE_UNAVAILABLE',503)
    // Never serialize SDK errors, headers, request bodies or provider error strings.
    return response({error:failure(error.code)},error.status,error.status===429?{'Retry-After':error.code==='RATE_LIMITED'?'60':String(3600-Math.floor(Date.now()/1000)%3600)}:{})
  }
}
async function inspect(run:ReturnType<typeof getRun>):Promise<Snapshot> {
  const status=await run.status
  if(status==='completed')return await run.returnValue as Snapshot
  const state=await latest(run)
  if(status==='cancelled')return {...state,status:'cancelled',stage:'cancelled'}
  if(status==='failed')return {...state,status:'failed',stage:'failed',error:failure(state.stage==='recognizing'?'BILLING_OUTCOME_UNKNOWN':'SERVICE_UNAVAILABLE')}
  return state
}
