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

test('combined updater serves only matching EXE, MSI and Mac packages and falls back atomically',async()=>{
 const original=globalThis.fetch
 const base='https://github.com/evanpanan/qingying/releases/download/v1.31.0/LightVid_1.31.0'
 const mac={url:base+'_aarch64.app.tar.gz',signature:'mac'}
 const nsis={url:base+'_x64-setup.exe',signature:'exe'}
 const msi={url:base+'_x64.msi',signature:'msi'}
 const platforms={'darwin-aarch64':mac,'windows-x86_64-nsis':nsis,'windows-x86_64-msi':msi}
 const payload={version:'1.31.0',notes:'release',pub_date:'2026-12-24T00:00:00Z',platforms}
 let status=0,body:any,requests:string[]=[]
 const response={setHeader:()=>{},status:(value:number)=>{status=value;return response},json:(v:any)=>{body=v},end:()=>{}}
 try{
  globalThis.fetch=async(url)=>{requests.push(String(url));return Response.json({...payload,url:'https://example.org',platforms:{...platforms,'windows-x86_64':mac}})}
  await handler({method:'GET'},response)
  assert.equal(status,200);assert.deepEqual(body,payload);assert.equal(requests.length,1)
  assert.match(requests[0],/latest-desktop\.json\?check=\d+/)
  for(const bad of [null,nsis,{...msi,signature:''},{...msi,url:msi.url+'?wrong'},{...msi,url:msi.url.replace('v1.31.0','v1.30.0')}]) {
   requests=[]
   globalThis.fetch=async(url)=>{
    requests.push(String(url))
    return Response.json({...payload,platforms:{...platforms,'windows-x86_64-msi':bad}})
   }
   await handler({method:'GET'},response)
   assert.equal(status,200);assert.deepEqual(body.platforms,{'darwin-aarch64':mac})
   assert.equal(requests.length,2);assert.match(requests[1],/\/latest\.json\?check=/)
  }
  globalThis.fetch=async()=>Response.json({...payload,platforms:{...platforms,'darwin-aarch64':msi}})
  await handler({method:'GET'},response);assert.equal(status,502)
  await handler({method:'POST'},response);assert.equal(status,405)
 }finally{globalThis.fetch=original}
})
