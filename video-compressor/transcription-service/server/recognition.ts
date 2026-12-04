import { failure } from './contracts.js'
export async function recognizeWav(bytes: Uint8Array, key: string, request: typeof fetch = fetch) {
  if (!key) return { error: failure('CONFIG_MISSING') }
  try {
    const response = await request('https://www.lightvid.app/api/transcribe', {
      method:'POST', headers:{Authorization:`Bearer ${key}`,'Content-Type':'audio/wav','Content-Length':String(bytes.length)},
      body:new Uint8Array(bytes).buffer, redirect:'error', signal:AbortSignal.timeout(58_000),
    })
    const data = await response.json() as any
    if(response.ok && typeof data.text==='string')return {text:data.text}
    if(data.code==='NO_SPEECH')return {text:''}
    if(data.code==='SERVICE_BUSY')return {error:failure('SERVICE_BUSY')}
    if(['PROVIDER_BALANCE_LOW','PROVIDER_AUTH_FAILED','CONFIG_MISSING','UNAUTHORIZED'].includes(data.code))return {error:failure(data.code==='UNAUTHORIZED'?'CONFIG_MISSING':data.code)}
    return {error:failure('BILLING_OUTCOME_UNKNOWN')}
  }catch{return {error:failure('BILLING_OUTCOME_UNKNOWN')}}
}
