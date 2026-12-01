import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'))
function rootRedirect(language?:string,cookie?:string){
 const match=(condition:any)=>{const value=condition.type==='cookie'?cookie:condition.type==='header'?language:undefined;return value!==undefined&&(condition.value===undefined||new RegExp('^(?:'+condition.value+')$').test(value))}
 const rule=config.redirects.find((r:any)=>r.source==='/'&&!r.has?.some((h:any)=>h.type==='host')&&r.has?.every(match)&&(!r.missing||r.missing.every((m:any)=>!match(m))))
 return rule?.destination
}
test('首访语言在发送HTML之前协商，明确偏好优先且不缓存为永久跳转',()=>{
 assert.equal(rootRedirect('en-US,en;q=0.9'),'/en')
 assert.equal(rootRedirect('fr-FR,fr;q=0.9'),'/en')
 assert.equal(rootRedirect('zh-CN,zh;q=0.9,en;q=0.8'),undefined)
 assert.equal(rootRedirect(undefined),undefined)
 assert.equal(rootRedirect('en-US','zh'),undefined)
 assert.equal(rootRedirect('zh-CN','en'),'/en')
 for(const rule of config.redirects.filter((r:any)=>r.source==='/'&&!r.has?.some((h:any)=>h.type==='host')))assert.equal(rule.permanent,false)
})
test('新增指南中英和旧域名均保留到正式域名的对应路径',()=>{
 for(const page of ['mov-to-mp4','video-to-mp3','remove-video-subtitles'])for(const language of ['','/en'])for(const host of ['lightvid.app','qingying-rosy.vercel.app'])assert(config.redirects.some((r:any)=>r.source===language+'/guides/'+page&&r.has?.some((h:any)=>h.type==='host'&&h.value===host)&&r.destination==='https://www.lightvid.app'+language+'/guides/'+page))
})
