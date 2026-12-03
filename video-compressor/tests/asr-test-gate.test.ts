import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/asr-test'
test('custom domains, aliases and preview requests cannot access private recognition',async()=>{
 const old={url:process.env.VERCEL_URL,env:process.env.VERCEL_ENV},request=globalThis.fetch;let calls=0
 globalThis.fetch=async()=>{calls++;throw Error('must not call')}
 try{
  process.env.VERCEL_URL='qingying-unique.vercel.app';process.env.VERCEL_ENV='production'
  for(const host of ['www.lightvid.app','lightvid.app','qingying-git-main.vercel.app']){let status=0;await handler({method:'POST',headers:{host}},{setHeader(){},status(n:number){status=n;return this},end(){},json(){}});assert.equal(status,404)}
  process.env.VERCEL_ENV='preview';let status=0;await handler({method:'POST',headers:{host:process.env.VERCEL_URL}},{setHeader(){},status(n:number){status=n;return this},end(){},json(){}});assert.equal(status,404);assert.equal(calls,0)
 }finally{globalThis.fetch=request;if(old.url===undefined)delete process.env.VERCEL_URL;else process.env.VERCEL_URL=old.url;if(old.env===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old.env}
})
