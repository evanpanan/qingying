import {t} from '../i18n/core'
import {byteLabel,transferStalled,type TransferStats} from '../lib/transfer-status'
export default function TransferStatus({stats,started,now,showBytes=true}:{showBytes?:boolean;stats?:TransferStats;started:number;now:number}){
 const stalled=transferStalled(stats,started,now)
 const processing=stats?.stage==='processing'
 return <div className={`transfer-status${stalled?' is-stalled':''}`} role={stalled?'status':undefined}>
 {showBytes&&stats&&stats.received>0&&<span>{byteLabel(stats.received)}{stats.total?` / ${byteLabel(stats.total)}`:''}</span>}
 {!processing&&!stalled&&!!stats?.speed&&<span>{byteLabel(stats.speed)}/s</span>}
 <span>{processing?t('正在整理文件…'):stalled?t('暂未收到新数据，可继续等待或停止后重试。'):stats?.stage==='retrying'?t('正在尝试其他下载方式…'):!stats?.received?t('正在连接下载源…'):''}</span>
 </div>
}
