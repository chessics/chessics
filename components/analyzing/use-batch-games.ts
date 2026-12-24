'use client'

import { useEffect, useState } from 'react'
import type { BatchGame } from '@/lib/sync/batch-games'

const TRY_AGAIN_MS = 4000

export function useBatchGames(jobId: string | null): BatchGame[] | null {
  const [games, setGames] = useState<BatchGame[] | null>(null)
  useEffect(() => {
    if (!jobId) return
    let on = true
    let timer: ReturnType<typeof setTimeout>
    const read = async (left: number) => {
      try {
        const res = await fetch(`/api/sync/games?jobId=${encodeURIComponent(jobId)}`)
        if (res.ok) {
          const body = (await res.json()) as { games: BatchGame[] }
          if (on) setGames(body.games)
          return
        }
        if (res.status === 404) return
      } catch {
      }
      if (on && left > 0) timer = setTimeout(() => read(left - 1), TRY_AGAIN_MS)
    }
    void read(1)
    return () => {
      on = false
      clearTimeout(timer)
    }
  }, [jobId])
  return games
}
