/** Completed audio is monotonic; preparation signals never replace it with a lower value. */
export function transcriptReporter(report:(n:number,text:string,rows?:any[],draftText?:string)=>void){
 let completed=0
 return (n:number,text:string,rows?:any[],draftText?:string)=>{if(Number.isFinite(n))completed=Math.max(completed,Math.min(100,Math.max(0,n)));report(completed,text,rows,draftText)}
}
