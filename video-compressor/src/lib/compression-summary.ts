import type {CompressionResult} from '../types'
export function compressionSummary(results:Pick<CompressionResult,'status'|'originalSize'|'compressedSize'>[]){
 const completed=results.filter(item=>item.status==='done')
 const original=completed.reduce((n,item)=>n+item.originalSize,0)
 const compressed=completed.reduce((n,item)=>n+item.compressedSize,0)
 return {original,compressed,saved:original-compressed}
}
