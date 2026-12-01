import {StrictMode} from 'react'
import {prerenderToNodeStream} from 'react-dom/static'
import App from '../src/App'
import {setRenderLocale,type Locale} from '../src/i18n/core'

// The same tree is hydrated by the browser. Never substitute bot-only copy or a fake window.
async function render(initialPath:string,locale:Locale):Promise<string>{
 setRenderLocale(locale)
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(new Error(`Prerender timed out: ${locale} ${initialPath}`)),30000)
 let failure:unknown
 try{
  // Completed large Suspense boundaries can still be outlined by the streaming SSR API.
  // Static generation must inline their real content instead of hiding it behind $RC scripts.
  const {prelude,postponed}=await prerenderToNodeStream(<StrictMode><App initialPath={initialPath}/></StrictMode>,{
   signal:controller.signal,
   progressiveChunkSize:Number.MAX_SAFE_INTEGER,
   onError(error:unknown){failure=error},
  })
  if(failure)throw failure
  if(postponed)throw new Error(`Unfinished prerender: ${locale} ${initialPath}`)
  const chunks:Buffer[]=[]
  for await(const chunk of prelude)chunks.push(Buffer.from(chunk))
  if(failure)throw failure
  return Buffer.concat(chunks).toString('utf8')
 }finally{clearTimeout(timer)}
}
// Locale is module state, so concurrent build callers are deliberately serialized.
let pending:Promise<unknown>=Promise.resolve()
export function renderPage(initialPath:string,locale:Locale):Promise<string>{
 const task=pending.then(()=>render(initialPath,locale))
 pending=task.then(()=>undefined,()=>undefined)
 return task
}
