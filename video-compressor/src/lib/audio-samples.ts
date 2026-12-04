/** Native decoding avoids downloading FFmpeg when the browser supports the codec. */
export async function nativeAudioSamples(file: File, signal: AbortSignal): Promise<Float32Array | null> {
  if (typeof OfflineAudioContext === 'undefined' || file.size > 50 * 1024 * 1024) return null
  try {
    signal.throwIfAborted()
    const context = new OfflineAudioContext(1, 1, 16000)
    const audio = await context.decodeAudioData(await file.arrayBuffer())
    signal.throwIfAborted()
    if (audio.sampleRate !== 16000 || !audio.length || !audio.numberOfChannels) return null
    const samples = new Float32Array(audio.length)
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      const values = audio.getChannelData(channel)
      for (let i = 0; i < samples.length; i++) samples[i] += values[i] / audio.numberOfChannels
    }
    return samples
  } catch (error) { if (signal.aborted) throw error; return null }
}
