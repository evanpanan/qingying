declare module '*translation-core.mjs' {
 export interface SpeechRow {text:string;start:number;end:number}
 export const WHISPER:{id:string;revision:string}
 export const KOKORO:{id:string;revision:string}
 export const VOICES:Record<string,string>
 export function wav(samples:Float32Array,rate?:number):Uint8Array
 export function strictTimedText(output:unknown,duration:number):SpeechRow[]
 export function timedText(output:unknown,duration:number,requireEnglish?:boolean):SpeechRow[]
 export function wrapCaption(text:string,max?:number):string[]
 export function subtitles(rows:SpeechRow[]):string
 export function transcribeSpeech(samples:Float32Array,duration:number,options?:{strictTiming?:boolean;language?:string;node?:boolean;cacheDir?:string;progress?:(text:string)=>void}):Promise<SpeechRow[]>
 export function translateSpeech(samples:Float32Array,duration:number,options?:{dub?:boolean;allowEmpty?:boolean;node?:boolean;cacheDir?:string;voice?:string;progress?:(text:string)=>void;check?:()=>void}):Promise<{rows:SpeechRow[];audio:{samples:Float32Array;rate:number}[]}>
}
declare module '*translation-render.mjs' {
 export function tempoFilter(ratio:number):string
 export function compositeFilter(width:number,height:number,regions:import('./cleanup-geometry').RepairRegion[],cues:import('*translation-core.mjs').SpeechRow[],offset?:number,repairGraph?:string):{filter:string;label:string}
 export function captionLayout(text:string,width:number):{font:number;lines:string[];height:number}
}

declare module '*region-time.mjs' {
 export function validRegionTime(r:{start?:number;end?:number}):boolean
 export function regionActive(r:{start?:number;end?:number},time:number):boolean
 export function regionEnable(r:{start?:number;end?:number},offset?:number):string
}

declare module '*text-mask.mjs' {
 export function textMask(rgb:Uint8Array,width:number,height:number,region:import('./cleanup-geometry').RepairRegion):{mask:Uint8Array;pixels:number;coverage:number}
 export function hasTextMask(region:import('./cleanup-geometry').RepairRegion):boolean
 export function maskReferenceTime(region:import('./cleanup-geometry').RepairRegion):number
}
declare module '*enhancement.mjs' {
 export function validEnhancement(mode?:string,size?:string):boolean
 export function enhancementDimensions(width:number,height:number,mode?:string,size?:string):{width:number;height:number}
 export function enhancementFilter(width:number,height:number,mode?:string,size?:string):string
}
