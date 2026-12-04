import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import handler from '../api/transcribe'
function speechFixture() {
  const bytes = new Uint8Array(32044), view = new DataView(bytes.buffer)
  for (const [offset, tag] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']] as const) bytes.set(new TextEncoder().encode(tag),offset)
  view.setUint32(4,32036,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true)
  view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,32000,true)
  return bytes
}

function response() {
  const res: any = new EventEmitter()
  res.code = 200; res.headers = {}; res.writableEnded = false
  res.setHeader = (key:string,value:string) => {res.headers[key]=value}
  res.status = (code:number) => {res.code=code;return res}
  res.json = (body:unknown) => {res.body=body;res.writableEnded=true;return res}
  res.end = () => {res.writableEnded=true}
  return res
}
test('paid route rejects invalid callers/audio; server credentials stay upstream; cached retries avoid billing', async () => {
  const previousKey = process.env.DEEPSEEK_API_KEY, previousFetch = globalThis.fetch
  process.env.DEEPSEEK_API_KEY = 'test-secret'
  let calls=0
  globalThis.fetch = async (url,options) => {calls++;assert.equal(url,'https://api.deepseek.com/v1/tools/asr');assert.equal(new Headers(options?.headers).get('Authorization'),'Bearer test-secret');return Response.json({text:'测试文案',duration_ms:1000})}
  const body=Buffer.from(speechFixture())
  const req={method:'POST',headers:{origin:'https://www.lightvid.app','content-type':'audio/wav','content-length':String(body.length),'x-vercel-forwarded-for':'test-client'},body}
  try {
    const denied=response();await handler({...req,headers:{...req.headers,origin:'https://evil.example'}},denied);assert.equal(denied.code,403);assert.equal(calls,0)
    const oversized=response();await handler({...req,headers:{...req.headers,'content-length':'5000000'}},oversized);assert.equal(oversized.code,413);assert.equal(calls,0)
    const invalid=response();await handler({...req,body:Buffer.alloc(body.length)},invalid);assert.equal(invalid.code,400);assert.equal(calls,0)
    const first=response();await handler(req,first);assert.equal(first.body.text,'测试文案');assert.equal(first.body.timing,'none');assert(!JSON.stringify(first.body).includes('test-secret'))
    const second=response();await handler(req,second);assert.equal(second.body.cached,true);assert.equal(calls,1)
  } finally {globalThis.fetch=previousFetch;if(previousKey===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=previousKey}
})

test('valid worker calls need no Origin; bad/revoked Bearer cannot fall back to web Origin', async t => {
  const old=process.env.LIGHTVID_TRANSCRIPTION_WORKER_KEYS, previous=process.env.DEEPSEEK_API_KEY
  const key='worker-test-'.repeat(6), body=Buffer.from(speechFixture())
  process.env.DEEPSEEK_API_KEY='test-secret';process.env.LIGHTVID_TRANSCRIPTION_WORKER_KEYS=JSON.stringify([key])
  t.after(()=>{if(old===undefined)delete process.env.LIGHTVID_TRANSCRIPTION_WORKER_KEYS;else process.env.LIGHTVID_TRANSCRIPTION_WORKER_KEYS=old;if(previous===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=previous})
  const req={method:'POST',headers:{authorization:`Bearer ${key}`,'content-type':'audio/wav','content-length':String(body.length)},body}
  const valid=response();await handler(req,valid);assert.equal(valid.code,200)
  const invalid=response();await handler({...req,headers:{...req.headers,authorization:'Bearer '+ 'bad'.repeat(24),origin:'https://www.lightvid.app'}},invalid);assert.equal(invalid.code,401)
  process.env.LIGHTVID_TRANSCRIPTION_WORKER_KEYS='[]'
  const revoked=response();await handler(req,revoked);assert.equal(revoked.code,401)
})
