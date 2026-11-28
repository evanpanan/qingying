import {useEffect,useRef,useSyncExternalStore} from 'react'
export interface TaskInfo{tool:string;label:string;progress?:number}
const tasks=new Map<symbol,TaskInfo>(),listeners=new Set<()=>void>();let snapshot:TaskInfo[]=[]
const notify=()=>{snapshot=[...tasks.values()];listeners.forEach(fn=>fn())}
export const desktopBusy=()=>tasks.size>0
export function useDesktopTask(busy:boolean,tool='download',label='正在处理',progress?:number){const token=useRef(Symbol());useEffect(()=>{if(!busy)return;const id=token.current;tasks.set(id,{tool,label,progress});notify();return()=>{tasks.delete(id);notify()}},[busy,tool,label,progress])}
export function useDesktopBusy(){return useSyncExternalStore(cb=>{listeners.add(cb);return()=>{listeners.delete(cb)}},desktopBusy,()=>false)}
export function useDesktopTasks(){return useSyncExternalStore(cb=>{listeners.add(cb);return()=>{listeners.delete(cb)}},()=>snapshot,()=>snapshot)}
