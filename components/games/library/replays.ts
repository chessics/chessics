'use client'

import { useSyncExternalStore } from 'react'
import { MAX_REPLAYS, type GameReplay } from '@/lib/games/replay'

const known = new Map<string, GameReplay | null>()
const asked = new Set<string>()
const listeners = new Set<() => void>()

export async function loadReplays(ids: readonly string[]): Promise<void> {
  const wanted = ids.filter((id) => !known.has(id) && !asked.has(id)).slice(0, MAX_REPLAYS)
  if (wanted.length === 0) return
  wanted.forEach((id) => asked.add(id))
  try {
    const res = await fetch(`/api/games/replay?ids=${wanted.join(',')}`)
    if (!res.ok) throw new Error(String(res.status))
    const { replays } = (await res.json()) as { replays: Record<string, GameReplay | null> }
    wanted.forEach((id) => known.set(id, replays[id] ?? null))
    listeners.forEach((tell) => tell())
  } catch {
    wanted.forEach((id) => asked.delete(id))
  }
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

export function useReplay(id: string | null): GameReplay | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (id ? known.get(id) : undefined),
    () => undefined,
  )
}
