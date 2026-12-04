// Per-tab drafts survive reloads without putting shared links back in the URL.
export function readWorkspaceValue(key: string): string {
  try { return window.sessionStorage.getItem(`lightvid:workspace:${key}`) ?? '' }
  catch { return '' }
}
export function writeWorkspaceValue(key: string, value: string): void {
  try {
    if (value) window.sessionStorage.setItem(`lightvid:workspace:${key}`, value)
    else window.sessionStorage.removeItem(`lightvid:workspace:${key}`)
  } catch { /* Storage restrictions must not block input or navigation. */ }
}
