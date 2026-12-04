import type { DownloadFormat } from './media'

export function transcriptMedia(formats: DownloadFormat[] = []): DownloadFormat | undefined {
  const audio = formats.filter(format => format.audioOnly), choices = audio.length ? audio : formats
  const size = (format: DownloadFormat) => {
    const bytes = format.filesize || format.filesizeApprox
    return typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : Infinity
  }
  const known = choices.filter(format => size(format) < Infinity)
  return known.length ? [...known].sort((a, b) => size(a) - size(b))[0] : audio.length ? audio[0] : formats.at(-1)
}
