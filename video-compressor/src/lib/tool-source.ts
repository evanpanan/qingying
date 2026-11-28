import {useEffect,useEffectEvent} from 'react'
import type {ProcessingGoal} from './cleanup-state'
export type ToolSource={file:string|File;name:string;size:number}
export type SourceTool='cleanup'|'convert'|'compress'|'transcribe'
const pending=new Map<SourceTool,ToolSource>();let goal:ProcessingGoal|undefined
export function openTool(tool:SourceTool,source?:ToolSource,nextGoal?:ProcessingGoal){if(source)pending.set(tool,source);if(nextGoal)goal=nextGoal;window.dispatchEvent(new CustomEvent('lightvid:navigate',{detail:tool}));window.location.hash=tool;window.dispatchEvent(new Event('lightvid:source'));}
export function chooseCleanupGoal(next:ProcessingGoal){goal=next;window.dispatchEvent(new Event('lightvid:goal'))}
export function takeCleanupGoal(){const value=goal;goal=undefined;return value}
export function useToolSource(tool:SourceTool,active:boolean,receive:(source:ToolSource)=>void){const receiveSource=useEffectEvent(receive);useEffect(()=>{if(!active)return;const consume=()=>{const source=pending.get(tool);if(source){pending.delete(tool);receiveSource(source)}};consume();window.addEventListener('lightvid:source',consume);return()=>window.removeEventListener('lightvid:source',consume)},[tool,active])}
