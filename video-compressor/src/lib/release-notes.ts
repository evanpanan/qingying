export function releaseItems(notes:string):string[]{
 const value=notes.trim();if(!value)return []
 const numbered=value.split(/\n(?=\s*\d+[.、．)]\s*)/).map(s=>s.replace(/^\s*\d+[.、．)]\s*/,'').trim()).filter(Boolean)
 if(numbered.length>1)return numbered
 return value.split(/\n+|(?<=[。；])\s*/).map(s=>s.replace(/^\s*\d+[.、．)]\s*/,'').trim()).filter(Boolean)
}
