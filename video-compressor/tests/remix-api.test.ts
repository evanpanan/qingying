import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import handler from '../api/remix-plan'
const rows=Array.from({length:20},(_,i)=>({text:`观点 ${i}`,start:i*5,end:i*5+4}))
function fixture(origin='https://www.lightvid.app',ip=crypto.randomUUID()){
 const req={method:'POST',headers:{origin,'content-type':'application/json','x-vercel-forwarded-for':ip},body:{duration:100,maximum:30,rows}}
 const res=Object.assign(new EventEmitter(),{code:0,body:null as any,headers:{} as Record<string,string>,writableEnded:false,destroyed:false,setHeader(k:string,v:string){this.headers[k]=v},status(n:number){this.code=n;return this},json(v:any){this.body=v;this.writableEnded=true;return this},end(){this.writableEnded=true;return this}})
 return {req,res}
}
test('API blocks untrusted origins, invalid ranges and non-JSON before provider calls; supports native CORS',async t=>{
 const key=process.env.DEEPSEEK_API_KEY;process.env.DEEPSEEK_API_KEY='mock-key';t.after(()=>{if(key===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=key})
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('must not call provider')})
 const bad=fixture('https://example.invalid');await handler(bad.req,bad.res);assert.equal(bad.res.code,403)
 const invalid=fixture();invalid.req.body.rows=[];await handler(invalid.req,invalid.res);assert.equal(invalid.res.code,400)
 const type=fixture();type.req.headers['content-type']='text/plain';await handler(type.req,type.res);assert.equal(type.res.code,415)
 for(const origin of ['tauri://localhost','http://tauri.localhost','https://tauri.localhost']){const f=fixture(origin);f.req.method='OPTIONS';await handler(f.req,f.res);assert.equal(f.res.code,204);assert.equal(f.res.headers['Access-Control-Allow-Origin'],origin)}
 assert.equal(calls,0)
})
test('concurrent identical plans share one paid request; later requests reuse result',async t=>{
 const key=process.env.DEEPSEEK_API_KEY;process.env.DEEPSEEK_API_KEY='mock-key';t.after(()=>{if(key===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=key})
 let calls=0,deliver!:(r:Response)=>void
 t.mock.method(globalThis,'fetch',()=>{calls++;return new Promise<Response>(resolve=>{deliver=resolve})})
 const ip=crypto.randomUUID(),first=fixture(undefined,ip),second=fixture(undefined,ip)
 const a=handler(first.req,first.res),b=handler(second.req,second.res);assert.equal(calls,1)
 deliver(Response.json({choices:[{message:{content:'{"clips":[{"title":"完整观点","first":0,"last":5}]}'}}]}));await Promise.all([a,b]);assert.equal(first.res.code,200);assert.deepEqual(first.res.body,second.res.body)
 const cached=fixture(undefined,ip);await handler(cached.req,cached.res);assert.equal(cached.res.code,200);assert.equal(calls,1)
})
test('temporary provider failure returns actionable code and never reveals credentials',async t=>{
 const key=process.env.DEEPSEEK_API_KEY;process.env.DEEPSEEK_API_KEY='mock-key';t.after(()=>{if(key===undefined)delete process.env.DEEPSEEK_API_KEY;else process.env.DEEPSEEK_API_KEY=key})
 t.mock.method(globalThis,'fetch',async()=>new Response('',{status:402}))
 const f=fixture();await handler(f.req,f.res);assert.equal(f.res.code,502);assert.equal(f.res.body.code,'PROVIDER_BALANCE_LOW');assert(!JSON.stringify(f.res.body).includes('mock-key'))
})
