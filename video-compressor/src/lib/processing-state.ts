/** Presentation of measured engine signals; never simulate a percentage or ETA. */
export function processingState(kind: 'parse' | 'transcript', status: string, progress?: number) {
  if (kind === 'parse') return { stage: 0, title: '正在解析链接', value: undefined, file: false }
  const model = /模型|model/i.test(status)
  const finalizing = /整理|封装|finaliz|formatting|finishing/i.test(status)
  const recognizing = finalizing || /识别|提取视频文案|recogniz|transcrib/i.test(status)
  const measured = status.match(/(\d+(?:\.\d+)?)\s*%/)
  const file = model && Boolean(measured)
  let value: number | undefined
  if (file) value = Math.min(100, Math.max(0, Number(measured![1])))
  else if (!model && Number.isFinite(progress) && progress! >= 10) value = Math.min(99, Math.max(0, Math.round(progress!)))
  return { stage: model ? 1 : recognizing ? 2 : 0,
    title: model ? '正在准备语音模型' : finalizing ? '正在整理文案' : recognizing ? '正在识别视频语音' : '正在读取视频内容', value, file }
}
