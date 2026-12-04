import assert from 'node:assert/strict'
import test from 'node:test'
import { readWorkspaceValue, writeWorkspaceValue } from '../src/lib/workspace-session'

test('draft and current tool survive reads; clearing a draft removes it', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { sessionStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } } })
  try {
    writeWorkspaceValue('download-input', '分享 https://example.com/video')
    writeWorkspaceValue('desktop-page', 'compress')
    assert.equal(readWorkspaceValue('download-input'), '分享 https://example.com/video')
    assert.equal(readWorkspaceValue('desktop-page'), 'compress')
    writeWorkspaceValue('download-input', '')
    assert.equal(readWorkspaceValue('download-input'), '')
    Object.defineProperty(globalThis, 'window', { configurable: true, get() { throw Error('blocked') } })
    assert.equal(readWorkspaceValue('download-input'), '')
    assert.doesNotThrow(() => writeWorkspaceValue('download-input', 'x'))
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})
