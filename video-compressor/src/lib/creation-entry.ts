import {readWorkspaceValue,writeWorkspaceValue} from './workspace-session'
export type CreationIntent='language'|'clip'
export interface RemixSource {url:string;mediaUrl?:string;formatId?:string;ext?:string;title:string}
export interface CreationRequest {source?:RemixSource;intent:CreationIntent}
let pending:CreationRequest|undefined
export function openCreation(source?:RemixSource,intent:CreationIntent='clip'){
 pending={source,intent}
 window.dispatchEvent(new CustomEvent('lightvid:navigate',{detail:'create'}))
 window.location.hash='create'
 window.dispatchEvent(new Event('lightvid:creation-source'))
}
export function takeCreationRequest(){
 const value=pending;pending=undefined
 try{const url=new URL(window.location.href),intent=url.searchParams.get('mode');if(intent==='language'||intent==='clip'){url.searchParams.delete('mode');window.history.replaceState(null,'',url.pathname+url.search+url.hash);return value??{intent}}}catch{/* SSR or restricted navigation. */}
 return value
}
export function saveCreationSource(source?:RemixSource){writeWorkspaceValue('creation-source',source?JSON.stringify(source):'')}
export function restoreCreationSource():RemixSource|undefined{
 try{const value=JSON.parse(readWorkspaceValue('creation-source'));if(typeof value?.url==='string'&&/^https?:\/\//.test(value.url)&&typeof value.title==='string')return {url:value.url,title:value.title,...(typeof value.mediaUrl==='string'&&/^https?:\/\//.test(value.mediaUrl)?{mediaUrl:value.mediaUrl}:{}),...(typeof value.formatId==='string'?{formatId:value.formatId}:{}),...(typeof value.ext==='string'?{ext:value.ext}:{})}}catch{/* Empty or unavailable session storage. */}
}
