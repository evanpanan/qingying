import { useEffect, useRef, useState } from 'react'
import { restoreTranscriptWorkspace, saveTranscriptWorkspace, type TranscriptWorkspace } from './transcript-workspace'

export function useTranscriptWorkspace(scope: string, value: TranscriptWorkspace,
  restore: (saved: TranscriptWorkspace) => void, skipRestore: () => boolean = () => false) {
  const apply = useRef(restore), skip = useRef(skipRestore)
  const [loadedScope, setLoadedScope] = useState<string | null>(null)
  useEffect(() => {
    const saved = restoreTranscriptWorkspace(scope)
    if (saved && !skip.current()) apply.current(saved)
    setLoadedScope(scope)
  }, [scope])
  useEffect(() => { if (loadedScope === scope) saveTranscriptWorkspace(scope, value) }, [scope, loadedScope, value])
  // Event handlers save synchronously so refresh immediately after an edit is safe.
  return (patch: Partial<TranscriptWorkspace>) => saveTranscriptWorkspace(scope, { ...(restoreTranscriptWorkspace(scope) ?? value), ...patch })
}
