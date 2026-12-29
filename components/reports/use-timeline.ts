'use client'

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react'
import type { Timeline } from '@/lib/report/timeline'
import type { ReportLines } from '@/lib/workbench/reports-page'

export const SentLines = createContext<ReportLines | null>(null)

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

export async function arrived(sent: ReportLines): Promise<Timeline | null> {
  if (sent.timeline) return sent.timeline
  try {
    return await sent.late
  } catch {
    return null
  }
}

async function load(id: string, sent: ReportLines | null = null): Promise<void> {
  if (asked.has(id)) return
  asked.add(id)
  const came = sent && (await arrived(sent))
  if (came) return put(id, came)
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
  const page = useContext(SentLines)
  const sent = page?.id === id ? page : null
  useEffect(() => {
    if (on) void load(id, sent)
  }, [id, on, sent])
  const read = useSyncExternalStore(subscribe, () => sent?.timeline ?? known.get(id), () => sent?.timeline ?? undefined)
  const retry = useCallback(() => {
    put(id, null)
    void load(id)
  }, [id])
  return { read, retry }
}
