'use client'

import { useEffect, useSyncExternalStore } from 'react'
import type { FinalBoard, WaitingGame } from '@/lib/analyze/wall'

let known: ReadonlyMap<string, FinalBoard | null> = new Map()
const asked = new Set<string>()
const listeners = new Set<() => void>()

async function read(games: readonly WaitingGame[]): Promise<void> {
  const ids = games.map((g) => g.id).filter((id) => !asked.has(id))
  if (ids.length === 0) return
  ids.forEach((id) => asked.add(id))
  try {
    const res = await fetch(`/api/games/boards?ids=${ids.join(',')}`)
    if (!res.ok) throw new Error(String(res.status))
    const { boards } = (await res.json()) as { boards: Record<string, FinalBoard | null> }
    known = new Map([...Array.from(known), ...ids.map((id) => [id, boards[id] ?? null] as const)])
    listeners.forEach((tell) => tell())
  } catch {
    ids.forEach((id) => asked.delete(id))
  }
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}
const now = () => known

export function useBoards(games: readonly WaitingGame[], size: number): ReadonlyMap<string, FinalBoard | null> {
  useEffect(() => {
    let on = true
    void read(games.slice(0, size)).then(() => (on ? read(games) : undefined))
    return () => { on = false }
  }, [games, size])
  return useSyncExternalStore(subscribe, now, now)
}
