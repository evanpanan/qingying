import type { DownloadFormat } from './media'

export function downloadFormatSize(format: Pick<DownloadFormat, 'filesize' | 'filesizeApprox'>): string {
  const valid = (size: unknown): size is number => typeof size === 'number' && Number.isFinite(size) && size > 0
  const exact = valid(format.filesize)
  const bytes = exact ? format.filesize : format.filesizeApprox
  if (!valid(bytes)) return ''
  const unit = bytes >= 1024 ** 3 ? 'GB' : bytes >= 1024 ** 2 ? 'MB' : bytes >= 1024 ? 'KB' : 'B'
  const divisor = { GB: 1024 ** 3, MB: 1024 ** 2, KB: 1024, B: 1 }[unit]
  return `${exact ? '' : '≈ '}${(bytes / divisor).toFixed(unit === 'B' ? 0 : 1)} ${unit}`
}

// Download MP3 encoding uses 192 kbit/s; container/tag overhead is excluded.
export function estimateMp3Bytes(seconds: number | undefined): number | undefined {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
    ? seconds * 192_000 / 8 : undefined
}
