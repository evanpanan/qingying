export interface RemixRow {text:string;start:number;end:number}
export interface ClipPlan {title:string;first:number;last:number}
export function validateRemixRows(input:unknown,duration:number,limit=2000):RemixRow[]{
 if(!Number.isFinite(duration)||duration<=0||duration>7200||!Array.isArray(input)||!input.length||input.length>limit)throw Error('没有可用于选段的真实时间戳')
 let end=0,total=0
 return input.map(row=>{
  if(!row||typeof row.text!=='string'||!row.text.trim()||row.text.length>3000||!Number.isFinite(row.start)||!Number.isFinite(row.end)||row.start<end-.15||row.start<0||row.end<=row.start||row.end>duration+.2)throw Error('视频时间戳无效，请重新识别')
  end=row.end;total+=row.text.length;if(total>100_000)throw Error('视频文案过长，请使用较短的视频')
  return {text:row.text.trim(),start:row.start,end:Math.min(row.end,duration)}
 })
}
export function validateClipPlans(input:unknown,rows:RemixRow[],maximum:number):ClipPlan[]{
 if(![30,60].includes(maximum)||!Array.isArray(input)||!input.length||input.length>3)throw Error('自动选段结果无效，请重试')
 const used=new Set<number>()
 return input.map(p=>{
  if(!p||typeof p.title!=='string'||!p.title.trim()||p.title.length>80||!Number.isInteger(p.first)||!Number.isInteger(p.last)||p.first<0||p.last<p.first||p.last>=rows.length)throw Error('自动选段结果无效，请重试')
  const length=rows[p.last].end-rows[p.first].start
  if(length<Math.min(5,rows.at(-1)!.end)||length>maximum+.05)throw Error('选段长度不合适，请重试')
  for(let i=p.first;i<=p.last;i++){if(used.has(i))throw Error('选段重复，请重试');used.add(i)}
  return {title:p.title.trim(),first:p.first,last:p.last}
 })
}
export function clipRows(rows:RemixRow[],plan:ClipPlan):RemixRow[]{
 const start=rows[plan.first].start
 return rows.slice(plan.first,plan.last+1).map(r=>({...r,start:r.start-start,end:r.end-start}))
}

// Merge adjacent word-level cues using their original boundaries, never estimated times.
export function prepareRemixRows(input:unknown,duration:number):RemixRow[]{
 const rows=validateRemixRows(input,duration,20000),out:RemixRow[]=[]
 for(const row of rows){
  const previous=out.at(-1)
  if(previous&&!/[。！？.!?]$/.test(previous.text)&&row.start-previous.end<1&&row.end-previous.start<=8&&previous.text.length+row.text.length<=100){previous.text+=' '+row.text;previous.end=row.end}
  else out.push({...row})
 }
 return validateRemixRows(out,duration)
}
