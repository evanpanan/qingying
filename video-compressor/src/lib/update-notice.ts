export type UpdateNotice={version:string;notes:string;date:string}
const KEY='lightvid-update-notice'
export function newerVersion(next:string,current:string){const parse=(value:string)=>/^\d+\.\d+\.\d+$/.test(value)?value.split('.').map(Number):null;const a=parse(next),b=parse(current);if(!a||!b)return false;for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i]}return false}
export function saveUpdateNotice(value:UpdateNotice){try{localStorage.setItem(KEY,JSON.stringify({...value,notes:value.notes.slice(0,16000)}))}catch{}}
export function clearUpdateNotice(){try{localStorage.removeItem(KEY)}catch{}}
export function loadUpdateNotice(current:string):UpdateNotice|null{try{const value=JSON.parse(localStorage.getItem(KEY)||'null');if(value&&typeof value.notes==='string'&&typeof value.date==='string'&&newerVersion(value.version,current))return value;clearUpdateNotice()}catch{clearUpdateNotice()}return null}
