import {FORMATS,type OutputFormat} from './media'

// Read an explicit output choice only when a new converter workspace is created.
export function converterEntryFormat(search:string):OutputFormat {
 const requested=new URLSearchParams(search).get('format')?.toLowerCase()
 return FORMATS.find(format=>format.id===requested)?.id ?? 'mp4'
}
