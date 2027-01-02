'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { IMPORT_STREAM_TYPE, readImportStream, type ImportEvent, type ImportSkipped } from '@/lib/import/stream'
import type { AccountPlatform } from '@/lib/accounts/rules'
import type { LibraryGame } from '@/lib/games/read-accuracy'
import { pref } from '@/lib/settings/store'

export type ImportState =
  | { phase: 'idle' }
  | { phase: 'checking'; sites: AccountPlatform[]; found: number }
  | { phase: 'done'; found: number; at: number; more: boolean; stopped?: AccountPlatform[]; asOf?: number }
  | { phase: 'failed'; sites: AccountPlatform[]; missing: boolean }

export const RECHECK_AFTER_MS = 35_000
export const FOLLOW_UPS_MS = [35_000, 45_000, 75_000] as const
export const STEADY_MS = 150_000
const MAX_FOLLOW_UPS = 26
const MAX_CONTINUED = 12

export type ImportRefusal = 'username_not_found' | 'site_unavailable' | 'invalid_username' | 'other'
type Ended = Extract<ImportEvent, { type: 'done' }>

export function useLiveImport({ enabled, onGames, onStored }: {
  enabled: boolean
  onGames: (games: LibraryGame[]) => void
  onStored: (count: number) => void
}) {
  const [state, setState] = useState<ImportState>({ phase: 'idle' })
  const running = useRef<Promise<unknown> | null>(null)
  const quiet = useRef(false)
  const askedAt = useRef(0)
  const next = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const followed = useRef(0)
  const continued = useRef(0)
  const gone = useRef(false)
  const latest = useRef({ onGames, onStored })
  latest.current = { onGames, onStored }

  const run = useCallback(async (named?: { platform: AccountPlatform; username: string }): Promise<{ refusal: ImportRefusal | null; again: number | null }> => {
    askedAt.current = Date.now()
    let sites: AccountPlatform[] = named ? [named.platform] : []
    let found = 0
    const followUp = () => {
      if (pref('import') === 'off') return null
      const n = followed.current++
      return n < MAX_FOLLOW_UPS ? FOLLOW_UPS_MS[n] ?? STEADY_MS : null
    }
    const failed = (at: AccountPlatform[] = sites, missing = false) => {
      if (named) setState({ phase: 'idle' })
      else if (!quiet.current) setState({ phase: 'failed', sites: at, missing })
    }
    if (!quiet.current) setState({ phase: 'checking', sites, found })
    try {
      const res = await fetch(followed.current > FOLLOW_UPS_MS.length ? '/api/import?steady' : '/api/import', {
        method: 'POST',
        headers: { Accept: IMPORT_STREAM_TYPE, ...(named ? { 'Content-Type': 'application/json' } : {}) },
        ...(named ? { body: JSON.stringify(named) } : {}),
      })
      if (!res.ok || !res.body) {
        const code = ((await res.json().catch(() => null)) as { error?: string } | null)?.error
        failed()
        return {
          refusal: code === 'username_not_found' || code === 'site_unavailable' || code === 'invalid_username' ? code : 'other',
          again: named ? null : followUp(),
        }
      }
      if (!res.headers.get('content-type')?.includes(IMPORT_STREAM_TYPE)) {
        const { skipped, retryAfter } = (await res.json()) as Partial<ImportSkipped>
        if (skipped !== 'recent') {
          setState({ phase: 'idle' })
          return { refusal: null, again: null }
        }
        const wait = (retryAfter ?? 30) * 1000
        setState({ phase: 'done', found: 0, at: Date.now() - Math.max(0, 30_000 - wait), more: false })
        return { refusal: null, again: wait + 500 }
      }
      let ended: Ended | null = null
      await readImportStream(res.body, (event) => {
        if (event.type === 'start') sites = event.sites
        if (event.type === 'games') {
          found += event.games.length
          latest.current.onGames(event.games)
        }
        if (event.type === 'done') ended = event
        else if (!quiet.current) setState({ phase: 'checking', sites, found })
      })
      const end = ended as Ended | null
      const missing = end?.missing ?? []
      const silent = end?.unreachable ?? []
      if (found === 0 && missing.length > 0) failed(missing, true)
      else if (found === 0 && (!end || end.failed || silent.length > 0)) failed(silent.length > 0 ? silent : sites)
      else setState({ phase: 'done', found, at: Date.now(), more: end?.more === true, stopped: silent, ...(end?.asOf ? { asOf: end.asOf } : {}) })
      if (found > 0) latest.current.onStored(found)
      if (end?.more && continued.current++ < MAX_CONTINUED) return { refusal: null, again: 300 }
      return { refusal: null, again: followUp() }
    } catch {
      failed()
      return { refusal: 'other', again: named ? null : followUp() }
    }
  }, [])

  const check = useCallback(async (named?: { platform: AccountPlatform; username: string }, silently = false): Promise<ImportRefusal | null> => {
    if (running.current) {
      if (!silently && quiet.current) {
        quiet.current = false
        if (!named) setState({ phase: 'checking', sites: [], found: 0 })
      }
      if (!named) return null
      await running.current
    }
    clearTimeout(next.current)
    quiet.current = silently
    const now = run(named)
    running.current = now
    const { refusal, again } = await now
    running.current = null
    if (again !== null && !gone.current) {
      next.current = setTimeout(() => {
        if (document.visibilityState === 'visible') void check(undefined, true)
      }, again)
    }
    return refusal
  }, [run])

  useEffect(() => {
    if (!enabled) return
    gone.current = false
    if (pref('import') === 'off') return () => {
      gone.current = true
      clearTimeout(next.current)
    }
    void check()
    const back = () => {
      if (document.visibilityState !== 'visible') return
      const since = Date.now() - askedAt.current
      followed.current = 0
      if (since > RECHECK_AFTER_MS) return void check()
      if (running.current) return
      clearTimeout(next.current)
      next.current = setTimeout(() => void check(undefined, true), RECHECK_AFTER_MS - since)
    }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => {
      gone.current = true
      clearTimeout(next.current)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('focus', back)
    }
  }, [enabled, check])

  return { state, check }
}
