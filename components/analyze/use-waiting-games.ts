'use client'

import { useCallback, useMemo, useState } from 'react'
import { useLiveImport, type ImportState } from '@/components/games/library/use-live-import'
import { addWaiting, waitingGame, type WaitingGame } from '@/lib/analyze/wall'
import type { LibraryGame } from '@/lib/games/read-accuracy'

export function useWaitingGames({ upNext, waiting, activeId, linked, live }: {
  upNext: Record<string, WaitingGame[]>
  waiting: Record<string, number>
  activeId: string | null
  linked: boolean
  live: boolean
}): { upNext: Record<string, WaitingGame[]>; waiting: Record<string, number>; added: Record<string, number>; check: ImportState } {
  const [arrived, setArrived] = useState<Record<string, WaitingGame[]>>({})
  const onGames = useCallback((games: LibraryGame[]) => {
    setArrived((was) => {
      const next = { ...was }
      for (const g of games) {
        const id = linked ? activeId : g.platform
        if (id && !g.is_analyzed) next[id] = [...(next[id] ?? []), waitingGame(g)]
      }
      return next
    })
  }, [linked, activeId])
  const { state: check } = useLiveImport({ enabled: live && activeId !== null, onGames, onStored: nothing })

  return useMemo(() => {
    const games = { ...upNext }
    const counts = { ...waiting }
    const news: Record<string, number> = {}
    for (const [id, more] of Object.entries(arrived)) {
      const known = new Set((upNext[id] ?? []).map((g) => g.id))
      const extra = more.filter((g) => !known.has(g.id) && known.add(g.id))
      games[id] = addWaiting(upNext[id] ?? [], extra)
      if (counts[id] !== undefined) counts[id] += extra.length
      news[id] = extra.length
    }
    return { upNext: games, waiting: counts, added: news, check }
  }, [upNext, waiting, arrived, check])
}

const nothing = () => {}
