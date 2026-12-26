'use client'

import { useEffect, useState } from 'react'
import { settingsError } from '@/lib/settings/messages'
import { DEFAULT_LEVEL, DEFAULT_PREFS, type PrefKey } from '@/lib/settings/prefs'
import { resetPrefs, usePrefs } from '@/lib/settings/store'
import { saveLevel, type AccountState } from './use-account'

export function useReset(state: AccountState, keys: readonly PrefKey[], { theme = false, level = false }: { theme?: boolean; level?: boolean }) {
  const now = usePrefs()
  const [undo, setUndo] = useState<(() => void) | null>(null)
  const [error, setError] = useState<string | null>(null)
  const kept = level && state.load.kind === 'ready' ? state.load.account.level : DEFAULT_LEVEL
  const changed = kept !== DEFAULT_LEVEL || (theme && now.theme !== 'system') || keys.some((k) => now.prefs[k] !== DEFAULT_PREFS[k])
  useEffect(() => { if (changed) setUndo(null) }, [changed])

  async function sendLevel(to: number, from: number) {
    const res = await saveLevel(state, to, from)
    if (!res.ok) setError(settingsError(res.code))
  }
  function press() {
    setError(null)
    if (!changed) {
      undo?.()
      return setUndo(null)
    }
    const back = resetPrefs(keys, theme)
    if (kept !== DEFAULT_LEVEL) void sendLevel(DEFAULT_LEVEL, kept)
    setUndo(() => () => {
      back()
      if (kept !== DEFAULT_LEVEL) void sendLevel(kept, DEFAULT_LEVEL)
    })
  }
  return { changed, canUndo: !changed && undo !== null, press, error }
}
