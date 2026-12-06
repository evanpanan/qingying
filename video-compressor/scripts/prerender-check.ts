/** Validate the public build result, not a separate bot-only template. */
export function assertPrerenderedPage(path:string,html:string){
 const fail=(reason:string)=>{throw new Error(`Prerender ${path}: ${reason}`)}
 if(!html.trim())fail('empty application output')
 if((html.match(/<h1(?:\s|>)/g)||[]).length!==1)fail('expected exactly one page heading')
 if(/<details(?:\s|>)/i.test(html))fail('website accordion returned')
 if(/<!--\$[!?]-->/.test(html)||html.includes('hidden id="S:'))fail('unresolved or outlined Suspense boundary')
 const required:Record<string,RegExp>={
  '/':/<textarea\b[^>]*\bid="share-link"/,
  '/video-downloader':/<textarea\b[^>]*\bid="share-link"/,
  '/video-to-text':/<textarea\b[^>]*\bid="share-link"/,
  '/video-repair':/class="cleanup-upload"/,
  '/video-converter':/class="converter-formats"/,
  '/video-compressor':/class="[^"\n]*compress-workspace/,
  '/ai-studio':/class="creation-page"/,
  '/guides':/class="guide-card-grid"/,
 }
 if(required[path]&&!required[path].test(html))fail('real tool or guide controls missing')
 if(path.startsWith('/guides/')&&!html.includes('class="guide-body"'))fail('guide body missing')
 if(path==='/privacy'){
  if(!html.includes('PostHog'))fail('analytics disclosure missing')
  if(!html.includes('DeepSeek'))fail('cloud speech disclosure missing')
  const preferences=html.match(/class="usage-preference"/g)||[]
  if(preferences.length!==1||!/<label\b[^>]*\bclass="usage-preference"[^>]*>(?:(?!<\/label>)[\s\S])*<input\b[^>]*\brole="switch"/.test(html))fail('expected one analytics preference switch')
 }else if(html.includes('class="usage-preference"'))fail('analytics preference outside privacy page')
}
