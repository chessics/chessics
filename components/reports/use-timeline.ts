'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { Timeline } from '@/lib/report/timeline'

type Read = Timeline | 'failed'
let known: ReadonlyMap<string, Read> = new Map()
const asked = new Set<string>()
const listeners = new Set<() => void>()
const put = (id: string, read: Read | null) => {
  const next = new Map(known)
  if (read) next.set(id, read)
  else next.delete(id)
  known = next
  listeners.forEach((tell) => tell())
}

async function load(id: string): Promise<void> {
  if (asked.has(id)) return
  asked.add(id)
  try {
    const res = await fetch(`/api/reports/games?id=${encodeURIComponent(id)}`)
    if (!res.ok) throw new Error(String(res.status))
    put(id, (await res.json()) as Timeline)
  } catch {
    put(id, 'failed')
    asked.delete(id)
  }
}

const subscribe = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

export function useTimeline(id: string, on = true): { read: Read | undefined; retry: () => void } {
  useEffect(() => {
    if (on) void load(id)
  }, [id, on])
  const read = useSyncExternalStore(subscribe, () => known.get(id), () => undefined)
  const retry = useCallback(() => {
    put(id, null)
    void load(id)
  }, [id])
  return { read, retry }
}
