import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
export const release=JSON.parse(readFileSync(new URL('../release-notes.json',import.meta.url),'utf8'))
export function numberedNotes(items=release.items){if(!Array.isArray(items)||!items.length||items.some(x=>typeof x!=='string'||!x.trim()))throw Error('更新说明必须为非空条目');return items.map((x,i)=>`${i+1}. ${x.trim()}`).join('\n')}
if(process.argv[1]===fileURLToPath(import.meta.url))process.stdout.write(numberedNotes()+'\n')
