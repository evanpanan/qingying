/** Native commands reject with strings; browser APIs usually reject with Error. */
export function errorMessage(error:unknown,fallback='操作失败，请重试'):string{
 const message=error instanceof Error?error.message:typeof error==='string'?error:''
 if(/^(?:TypeError:\s*)?(?:Load failed|Failed to fetch|NetworkError(?: when attempting to fetch resource\.)?|The Internet connection appears to be offline\.)$/i.test(message.trim()))return '网络连接失败，请检查网络后重试'
 if(message.trim())return message
 return fallback
}
