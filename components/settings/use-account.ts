'use client'

import { useCallback, useEffect, useState } from 'react'
import type { AccountSummary } from '@/lib/settings/account'
import { meetAgain } from '@/lib/settings/store'

export type AccountLoad = { kind: 'signed-out' } | { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; account: AccountSummary }

export interface AccountState {
  load: AccountLoad
  retry: () => void
  patch: (change: Partial<AccountSummary>) => void
}

export function useAccount(signedIn: boolean): AccountState {
  const [load, setLoad] = useState<AccountLoad>({ kind: signedIn ? 'loading' : 'signed-out' })
  const read = useCallback(async (isOff: () => boolean) => {
    setLoad({ kind: 'loading' })
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' })
      if (isOff()) return
      if (res.status === 401) return setLoad({ kind: 'signed-out' })
      if (!res.ok) throw new Error(String(res.status))
      const account = (await res.json()) as AccountSummary
      if (isOff()) return
      meetAgain(account.prefs)
      setLoad({ kind: 'ready', account })
    } catch {
      if (!isOff()) setLoad({ kind: 'failed' })
    }
  }, [])
  useEffect(() => {
    if (!signedIn) return setLoad({ kind: 'signed-out' })
    let off = false
    void read(() => off)
    return () => { off = true }
  }, [signedIn, read])
  return {
    load,
    retry: () => void read(() => false),
    patch: (change) => setLoad((now) => (now.kind === 'ready' ? { kind: 'ready', account: { ...now.account, ...change } } : now)),
  }
}

let levels: Promise<unknown> = Promise.resolve()
let picks = 0
let held: number | null = null

export async function saveLevel(state: AccountState, level: number, before: number): Promise<{ ok: true } | { ok: false; code: string | undefined }> {
  const pick = ++picks
  held ??= before
  state.patch({ level })
  const mine = levels.then(() => post('/api/settings/level', { level }))
  levels = mine
  const res = await mine
  if (res.ok) held = level
  if (pick === picks) {
    if (!res.ok) state.patch({ level: held })
    held = null
  }
  return res
}

export async function post<T = unknown>(path: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; code: string | undefined }> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    return res.ok ? { ok: true, data: data as T } : { ok: false, code: (data as { error?: string }).error }
  } catch {
    return { ok: false, code: undefined }
  }
}
