import {mkdirSync,copyFileSync,chmodSync} from 'node:fs'
if(process.platform==='linux'){
 mkdirSync('server/bin',{recursive:true});copyFileSync(process.execPath,'server/bin/node');chmodSync('server/bin/node',0o755);console.log('Bundled build Node runtime for Python YouTube extraction')
}
