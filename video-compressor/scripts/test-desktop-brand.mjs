import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
const app=process.env.LIGHTVID_APP
assert(app,'LIGHTVID_APP is required')
const run=(cmd,args)=>{const r=spawnSync(cmd,args,{maxBuffer:20*1024*1024});assert.equal(r.status,0,r.stderr?.toString());return r.stdout}
const name=run('/usr/libexec/PlistBuddy',['-c','Print :CFBundleIconFile',join(app,'Contents/Info.plist')]).toString().trim()
assert.equal(name,'lightvid-mark.icns')
const shipped=join(app,'Contents/Resources',name)
assert.deepEqual(readFileSync(shipped),readFileSync(resolve('src-tauri/icons/lightvid-mark.icns')))
const scratch=mkdtempSync(join(tmpdir(),'lightvid-brand-'))
try{
 const png=join(scratch,'icon.png');run('/usr/bin/sips',['-s','format','png',shipped,'--out',png])
 const header=readFileSync(png),width=header.readUInt32BE(16),height=header.readUInt32BE(20)
 assert(width>=512&&height===width)
 const rgba=run(join(app,'Contents/MacOS/ffmpeg'),['-v','error','-i',png,'-f','rawvideo','-pix_fmt','rgba','-'])
 const pixel=(x,y)=>Array.from(rgba.subarray((Math.floor(y*height)*width+Math.floor(x*width))*4,(Math.floor(y*height)*width+Math.floor(x*width))*4+4))
 for(const point of [[.25,.5],[.5,.18],[.5,.82]])assert.deepEqual(pixel(...point),[213,75,56,255],'mark must use the same flat red as the website')
 assert.deepEqual(pixel(.5,.5),[247,246,242,255],'play mark must use the website paper colour')
 console.log('PACKAGED BRAND PASS: revisioned icon resource, source identity and flat website mark verified')
}finally{rmSync(scratch,{recursive:true,force:true})}
