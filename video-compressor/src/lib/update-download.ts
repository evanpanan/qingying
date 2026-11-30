// A notification may outlive the release asset it originally referred to.
// Refresh before downloading, and retry a missing asset once with a new manifest.
export async function downloadFreshUpdate<T>(refresh:()=>Promise<T>,transfer:(update:T)=>Promise<void>):Promise<void>{
 for(let attempt=0;attempt<2;attempt++){
  const update=await refresh()
  try{await transfer(update);return}catch(error){
   if(attempt===1||/signature|签名|校验|cancel|已停止/i.test(String(error))||!/(?:status\s*:?\s*404\b|\b404\s+Not Found\b|timeout|timed out|connect|network|error sending request|error decoding response body)/i.test(String(error)))throw error
  }
 }
}

export function updateDownloadMessage(error:unknown){
 const raw=String(error)
 if(/signature|签名|校验/i.test(raw))return '更新包校验失败，请重新下载。'
 if(/no space|disk full|磁盘|空间不足/i.test(raw))return '更新包无法保存，请先释放磁盘空间后重试。'
 if(/permission denied|read.only|EACCES|权限/i.test(raw))return '更新包无法保存，请检查应用缓存文件夹的写入权限。'
 if(/timeout|timed out|connect|network|error sending request|error decoding response body|连接|网络|超时/i.test(raw))return '更新下载连接中断，请重试。'
 return '更新下载未完成，请重试。'
}
