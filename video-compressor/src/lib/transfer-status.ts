export type TransferStage='connecting'|'download'|'processing'|'retrying'
export interface TransferSample {received:number;total?:number;speed?:number;stage?:TransferStage}
export interface TransferStats extends TransferSample {lastByteAt:number;sampleAt:number;speedBytes?:number;speedAt?:number}
export function sampleTransfer(previous:TransferStats|undefined,sample:TransferSample,now:number):TransferStats{
 const received=sample.stage==='processing'&&previous?previous.received:Number.isFinite(sample.received)?Math.max(0,sample.received):0
 const total=Number.isFinite(sample.total)&&sample.total!>=received&&sample.total!>0?sample.total:sample.stage==='processing'?previous?.total:undefined
 const reset=!previous||received<previous.received
 const delta=previous?received-previous.received:0,seconds=previous?(now-(previous.speedAt??previous.sampleAt))/1000:0
 const measure=!reset&&seconds>=.5
 const speedBytes=reset||measure?received:previous?.speedBytes??received,speedAt=reset||measure?now:previous?.speedAt??now
 const measured=sample.speed!==undefined&&Number.isFinite(sample.speed)&&sample.speed>=0?sample.speed:measure&&delta>0?(received-(previous?.speedBytes??0))/seconds:undefined
 return {received,total,stage:sample.stage||'download',speed:measured??(reset?undefined:previous?.speed),lastByteAt:reset||delta>0||previous?.stage!==sample.stage?now:previous.lastByteAt,sampleAt:now,speedBytes,speedAt}
}
export function transferStalled(stats:TransferStats|undefined,started:number,now:number){return stats?.stage!=='processing'&&now-(stats?.lastByteAt??started)>=20000}
export function byteLabel(bytes:number){if(bytes>=1024*1024*1024)return `${(bytes/1024/1024/1024).toFixed(1)} GB`;if(bytes>=1024*1024)return `${(bytes/1024/1024).toFixed(1)} MB`;return `${Math.max(0,bytes/1024).toFixed(0)} KB`}
