/** Keep only a bounded number of videos in memory until the user chooses a save target. */
export type PreparedVideo={file:File;url:string}
const videos=new Map<string,PreparedVideo>()
const MAX_BYTES=200*1024*1024
export function isMobileBrowser(){return typeof navigator!=='undefined'&&(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))}
export function prepareMobileVideo(blob:Blob,name:string):PreparedVideo|undefined{
 if(blob.size>MAX_BYTES)return undefined
 const ext=name.split('.').at(-1)?.toLowerCase()
 const mime:Record<string,string>={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',mkv:'video/x-matroska'}
 const actual=blob.type.split(';')[0].toLowerCase()
 const known:Record<string,string>={'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','video/x-matroska':'mkv'}
 const actualExt=known[actual]
 const filename=actualExt&&mime[ext??'']!==actual?name.replace(/\.[^.]+$/,'')+'.'+actualExt:name
 const file=new File([blob],filename,{type:actualExt?actual:mime[ext??'']||blob.type||'application/octet-stream'})
 while(videos.size&&([...videos.values()].reduce((sum,value)=>sum+value.file.size,0)+file.size>MAX_BYTES||videos.size>=2)){const oldest=videos.keys().next().value!;URL.revokeObjectURL(oldest);videos.delete(oldest)}
 const url=URL.createObjectURL(file);const value={file,url};videos.set(url,value);return value
}
export function getPreparedVideo(url?:string){return url?videos.get(url):undefined}
export function canShareVideo(value:PreparedVideo){try{return typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[value.file]})}catch{return false}}
/** Called directly from a click; no network work before navigator.share consumes activation. */
export function sharePreparedVideo(url:string){const value=videos.get(url);if(!value)throw Error('视频已释放，请重新准备');if(!canShareVideo(value))throw Error('当前浏览器不支持视频分享，请下载文件');return navigator.share({files:[value.file]})}
export function downloadPreparedVideo(url:string){const value=videos.get(url);if(!value)throw Error('视频已释放，请重新准备');const link=document.createElement('a');link.href=url;link.download=value.file.name;document.body.appendChild(link);link.click();link.remove()}
export function clearPreparedVideos(){for(const url of videos.keys())URL.revokeObjectURL(url);videos.clear()}
