'use client'

import { useEffect, useMemo, useState } from 'react'
import { prefersReducedMotion } from '@/lib/motion'
import { boardAt, type GameReplay } from '@/lib/games/replay'
import type { BatchGame } from '@/lib/sync/batch-games'

const MOVE_MS = 560
const HOLD_MS = 2600
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'

const read = new WeakMap<BatchGame, GameReplay | null>()

function useReplayOf(game: BatchGame | null): GameReplay | null | undefined {
  const [, tell] = useState(0)
  useEffect(() => {
    if (!game || read.has(game)) return
    let on = true
    void import('@/lib/games/read-replay').then(({ gameReplay }) => {
      if (!read.has(game)) read.set(game, gameReplay(game.pgn, game.result))
      if (on) tell((n) => n + 1)
    }, () => {})
    return () => { on = false }
  }, [game])
  return game ? read.get(game) : undefined
}

export interface Playback {
  board: string
  last: [string, string] | null
  ply: number
  san: string | null
  ended: boolean
}

export function usePlayback(game: BatchGame | null, { playing, still, onEnd }: { playing: boolean; still: boolean; onEnd?: () => void }): Playback {
  const replay = useReplayOf(still ? null : game)
  const [at, setAt] = useState<{ game: BatchGame | null; ply: number }>({ game, ply: 0 })
  const end = replay?.sans.length ?? 0
  const held = !playing && at.game !== game
  const ply = at.game === game ? Math.min(at.ply, end) : 0

  useEffect(() => {
    if (!playing || still || end === 0) return
    const t = setTimeout(() => {
      if (ply < end) return setAt({ game, ply: ply + 1 })
      if (onEnd) return onEnd()
      setAt({ game, ply: 0 })
    }, ply >= end ? HOLD_MS : ply === 0 ? MOVE_MS * 1.6 : MOVE_MS)
    return () => clearTimeout(t)
  }, [playing, still, end, ply, game, onEnd])

  return useMemo(() => {
    const final = game?.final
    if (still || (game && (held || replay === null))) return { board: final?.board ?? START, last: final?.last ?? null, ply: 0, san: null, ended: true }
    const now = replay ? boardAt(replay, ply) : null
    return { board: now?.board ?? START, last: now?.last ?? null, ply, san: ply > 0 ? replay?.sans[ply - 1] ?? null : null, ended: end > 0 && ply >= end }
  }, [still, held, game, replay, ply, end])
}

export const useReducedMotion = (): boolean => {
  const [reduced, setReduced] = useState(false)
  useEffect(() => setReduced(prefersReducedMotion()), [])
  return reduced
}
