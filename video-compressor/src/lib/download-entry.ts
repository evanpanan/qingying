import {shareUrl} from './media'
/** External handoffs prefill only: parsing and downloads still require a click. */
export function downloadEntry(search:string){
 const params=new URLSearchParams(search)
 if(params.get('from')!=='cheesecool')return ''
 const value=params.get('url')
 if(!value||value.length>4096)return ''
 try{return shareUrl(value)}catch{return ''}
}
