import type {TranscriptResult} from './transcript'
export interface TranscriptRecord {id:number;name:string;date:string;result:TranscriptResult}
export function transcriptHistory():TranscriptRecord[]{try{return JSON.parse(localStorage.getItem('lightvid-transcripts')||'[]').slice(0,5)}catch{return []}}
export function rememberTranscript(name:string,result:TranscriptResult){const list=[{id:Date.now(),name,date:new Date().toLocaleDateString('zh-CN'),result},...transcriptHistory()].slice(0,5);try{localStorage.setItem('lightvid-transcripts',JSON.stringify(list));window.dispatchEvent(new Event('lightvid:transcripts-change'));return true}catch{return false}}
