export type DownloadRecovery='retry'|'reparse'|'open-source'|'none'
export function downloadProblem(value:unknown):{message:string;action:DownloadRecovery}{
 const raw=value instanceof Error?value.message:String(value??'')
 if(['请粘贴包含链接的分享文案','请使用公开网站的 HTTPS 作品链接','请使用单个作品链接','暂不支持持续录制直播，请使用已发布的作品'].includes(raw))return{message:raw,action:'none'}
 if(/disk full|no space|read.only|EACCES|Permission denied|磁盘|空间不足|保存.*失败/i.test(raw))return{message:'无法保存文件，请检查磁盘空间和下载文件夹权限。',action:'retry'}
 // Specific terminal/site cases precede generic HTTP/network diagnostics.
 if(/DRM|数字版权|受保护|encrypted media/i.test(raw))return{message:'这个视频受版权保护，暂时无法下载。',action:'none'}
 if(/deleted|removed|not found|不存在|已删除|已下架|404/i.test(raw))return{message:'视频可能已删除或链接已失效，请重新复制作品链接。',action:'reparse'}
 if(/private|login|log in|sign in|cookies|authentication|登录|私密|访问权限|members.only/i.test(raw))return{message:'这个视频需要登录或访问权限，请先打开原网页确认可以观看。',action:'open-source'}
 if(/captcha|verify|verification|not a bot|验证|人机/i.test(raw))return{message:'平台要求验证，请先在原网页完成验证后再试。',action:'open-source'}
 if(/geo.?restrict|region|country|地区|区域限制/i.test(raw))return{message:'这个视频在当前地区暂时无法访问。',action:'open-source'}
 if(/unsupported|not supported|暂不支持|不支持的网站|无可用|未找到可下载/i.test(raw))return{message:'暂时无法读取这个作品，可以确认原网页可播放后重新解析。',action:'reparse'}
 if(/403|410|过期|重新解析|资源.*变化/i.test(raw))return{message:'下载地址可能已过期，请重新解析后再下载。',action:'reparse'}
 if(/429|rate.?limit|too many|频繁|限流/i.test(raw))return{message:'平台请求过于频繁，请稍后重试。',action:'retry'}
 if(/network|fetch|connect|timed? ?out|timeout|连接|网络|超时|传输|下载源|下载.*失败/i.test(raw))return{message:'下载连接中断，请检查网络后重试。',action:'retry'}
 return{message:'下载未完成，请重试；仍失败时可重新解析链接。',action:'retry'}
}
