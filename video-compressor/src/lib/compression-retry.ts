import type {CompressionSettings,CompressionResult} from '../types'
export type CompressionAttempt=Pick<CompressionResult,'status'>&{completedSettings?:CompressionSettings}
export function compressionSettingsChanged(previous:CompressionSettings|undefined,current:CompressionSettings){
 return !previous||previous.quality!==current.quality||previous.resolution!==current.resolution||previous.outputFormat!==current.outputFormat
}
export function needsCompression(item:CompressionAttempt,settings:CompressionSettings){
 return item.status==='pending'||item.status==='error'||item.status==='done'&&compressionSettingsChanged(item.completedSettings,settings)
}
