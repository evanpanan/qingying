/** Native commands reject with strings; browser APIs usually reject with Error. */
export function errorMessage(error:unknown,fallback='操作失败，请重试'):string{
 if(error instanceof Error)return error.message||fallback
 if(typeof error==='string'&&error.trim())return error
 return fallback
}
