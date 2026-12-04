import assert from 'node:assert/strict'
import test from 'node:test'
import { nativeAudioSamples } from '../src/lib/audio-samples'

test('native decoder mixes stereo and safely falls back for unsupported codecs', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'OfflineAudioContext')
  class Decoder {
    async decodeAudioData() { return {sampleRate:16000,length:2,numberOfChannels:2,getChannelData:(channel:number)=>new Float32Array(channel ? [.6,.2] : [.2,.6])} }
  }
  Object.defineProperty(globalThis,'OfflineAudioContext',{configurable:true,value:Decoder})
  try {
    const file = new File([new Uint8Array(10)],'audio.mp4')
    const samples = await nativeAudioSamples(file,new AbortController().signal)
    assert(samples);assert(Math.abs(samples[0]-.4)<.00001);assert(Math.abs(samples[1]-.4)<.00001)
    Object.defineProperty(globalThis,'OfflineAudioContext',{configurable:true,value:class {async decodeAudioData(){throw Error('unsupported codec')}}})
    assert.equal(await nativeAudioSamples(file,new AbortController().signal),null)
    const cancelled=new AbortController();cancelled.abort()
    await assert.rejects(nativeAudioSamples(file,cancelled.signal))
  } finally {if(previous)Object.defineProperty(globalThis,'OfflineAudioContext',previous);else Reflect.deleteProperty(globalThis,'OfflineAudioContext')}
})
