// A notification may outlive the release asset it originally referred to.
// Refresh before downloading, and retry a missing asset once with a new manifest.
export async function downloadFreshUpdate<T>(refresh:()=>Promise<T>,transfer:(update:T)=>Promise<void>):Promise<void>{
 for(let attempt=0;attempt<2;attempt++){
  const update=await refresh()
  try{await transfer(update);return}catch(error){
   if(attempt===1||!/(?:status\s*:?\s*404\b|\b404\s+Not Found\b)/i.test(String(error)))throw error
  }
 }
}
