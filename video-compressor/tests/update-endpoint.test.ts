import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/update.ts'
test('更新接口禁止缓存并验证发布地址，失败不会返回无更新',async()=>{
 const original=globalThis.fetch,headers:Record<string,string>={};let status=0,body:any,request=''
 const response={setHeader:(name:string,value:string)=>{headers[name]=value},status:(value:number)=>{status=value;return response},json:(value:any)=>{body=value},end:()=>{}}
 try{
  globalThis.fetch=(async(url:any)=>{request=String(url);return Response.json({version:'1.20.0',platforms:{'darwin-aarch64':{url:'https://github.com/evanpanan/qingying/releases/download/v1.20.0/LightVid_1.20.0_aarch64.app.tar.gz',signature:'signed'}}})}) as typeof fetch
  await handler({method:'GET'},response);assert.equal(status,200);assert.equal(body.version,'1.20.0');assert.match(headers['Cache-Control'],/no-store/);assert.match(request,/latest.json\?check=\d+/)
  globalThis.fetch=(async()=>{throw Error('offline')}) as typeof fetch;await handler({method:'GET'},response);assert.equal(status,502);assert(body.error)
  globalThis.fetch=(async()=>Response.json({version:'1.20.0',platforms:{'darwin-aarch64':{url:'https://example.com/fake.tar.gz',signature:'signed'}}})) as typeof fetch;await handler({method:'GET'},response);assert.equal(status,502)
 }finally{globalThis.fetch=original}
})
