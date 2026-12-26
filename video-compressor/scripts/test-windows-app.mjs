// Windows CI only. Exercise the installed WebView and Rust commands, not a dev server.
import {spawn, execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {readFileSync, statSync} from 'node:fs'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

assert.equal(process.env.LIGHTVID_RUNNER, 'github-hosted')
assert.equal(process.platform, 'win32')
const [dir, kind] = process.argv.slice(2)
const port = kind === 'exe' ? 9322 : 9323
const pin = JSON.parse(readFileSync(new URL('./windows-release.json',import.meta.url)))
const promo = 'https://raw.githubusercontent.com/evanpanan/qingying/4cb680e7f1ac58dd0c20b73831fc54e91098fd31/promo-video/out/qingying-promo-nobgm.mp4'
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const app = spawn(join(dir,'lightvid.exe'), [], { cwd:dir, stdio:'inherit', env:{
  ...process.env, WEBVIEW2_USER_DATA_FOLDER:join(process.env.RUNNER_TEMP,'webview-'+kind),
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:`--remote-debugging-port=${port} --disable-gpu`,
}})
let socket, sequence=0
async function evaluate(expression) {
  const id=++sequence
  const message = new Promise((resolve,reject)=>{
    function receive(event) {
      const msg=JSON.parse(event.data)
      if(msg.id!==id)return
      socket.removeEventListener('message',receive)
      if(msg.error || msg.result.exceptionDetails)reject(Error(JSON.stringify(msg.error || msg.result.exceptionDetails)))
      else resolve(msg.result.result.value)
    }
    socket.addEventListener('message',receive)
  })
  socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}))
  return message
}
const invoke = (name, args={}) => evaluate(`window.__TAURI_INTERNALS__.invoke("${name}",${JSON.stringify(args)})`)
const timeout=setTimeout(()=>{app.kill(); throw Error('WebView2 test timed out')}, 210000)
try {
  for(let i=0;i<120;i++){
    assert.equal(app.exitCode,null,'application exited during launch')
    const targets=await fetch(`http://127.0.0.1:${port}/json/list`,{signal:AbortSignal.timeout(1500)}).then(r=>r.json()).catch(()=>[])
    const target=targets.find(t=>t.type==='page'&&/^https?:\/\/tauri\.localhost\//.test(t.url))
    if(target){
      socket=new WebSocket(target.webSocketDebuggerUrl)
      await once(socket,'open')
      break
    }
    if(i===35||i===110){
      console.log('WebView targets',targets.map(t=>t.type+' '+t.url.split('?')[0]))
      execFileSync('pwsh',['-NoProfile','-Command',`
        Get-Process -Name lightvid,msedgewebview2 -ErrorAction SilentlyContinue | Format-Table Id,ProcessName,MainWindowHandle,MainWindowTitle,Responding
        Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" | ForEach-Object { if ($_.CommandLine -match '--remote-debugging-port=[0-9]+') { $Matches[0] } }
        Get-NetTCPConnection -LocalPort ${port} -ErrorAction SilentlyContinue | Format-Table LocalAddress,LocalPort,State
        exit 0`],{stdio:'inherit'})
      console.log('WebView status',await fetch('http://localhost:'+port+'/json/version').then(r=>r.status).catch(e=>e.cause?.code))
    }
    await sleep(500)
  }
  assert(socket,'installed WebView2 did not load')
  for(let i=0;i<50 && !await evaluate("!!document.querySelector('.desktop-app [data-tool=compress]')");i++)await sleep(300)
  const tabs=await evaluate("[...document.querySelectorAll('.desktop-sidebar [data-tool]')].map(el=>el.dataset.tool)")
  console.log(kind,'loaded',tabs)
  for(const name of ['download','compress','convert','cleanup','create'])assert(tabs.includes(name))
  assert.equal(await invoke('plugin:app|version'),pin.version)
  const engine=await invoke('native_engine_info')
  assert(engine.extractors>100)
  console.log('Extractor',engine.version,'count',engine.extractors)
  const input=await invoke('native_download',{url:promo,taskId:'smoke-'+kind,outputFormat:'original',mediaUrl:promo,sourceExt:'mp4',title:'轻影验收',mediaType:'video'})
  console.log('Downloaded',input)
  const digest='182bf8cb6d48127a4a1c497d87ad158cfd05ac1d4d0f1bd2af5cd2f95f6d3649'
  assert.equal(sha(input),digest)
  await evaluate("document.querySelector('[data-tool=compress]').click()")
  for(let i=0;i<50 && !await evaluate("!!document.querySelector('.desktop-compressor .compress-upload')");i++)await sleep(300)
  assert(await evaluate("!!document.querySelector('.desktop-compressor .compress-upload')"))
  const output=await invoke('compress_video',{taskId:'compress-'+kind,inputPath:input,outputPath:join(process.env.RUNNER_TEMP,kind+'-压缩.mp4'),settings:{quality:'high-compress',resolution:'480p'}})
  assert(output.compressed_size>0 && output.compressed_size<output.original_size)
  const audio=await invoke('convert_video',{taskId:'audio-'+kind,inputPath:input,format:'mp3'})
  for(const item of [output,audio]){
    assert.equal(statSync(item.output_path).size,item.compressed_size)
    execFileSync(join(dir,'ffmpeg.exe'),['-v','error','-xerror','-i',item.output_path,'-f','null','-'],{timeout:60000})
  }
  assert.equal(sha(input),digest)
  console.log(kind,'verified download and original SHA256; video bytes',output.original_size,'->',output.compressed_size,'MP3 bytes',audio.compressed_size)
} finally {
  clearTimeout(timeout)
  socket?.close()
  if(app.exitCode===null){const exited=once(app,'exit');app.kill();await exited}
}
