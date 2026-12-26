import type { Color, Result } from '@/lib/supabase/types'
import { keyMoment, type KeyMomentMove } from '@/lib/review/key-moment'
import type { DecidedAtChain } from '@/lib/review/decided-at'
import { reviewClock } from '@/lib/review/clock-view'
import { moveX } from './tracks'

export function scanStopPly(input: {
  result: Result | null
  userColor: Color | null
  chains: readonly DecidedAtChain[]
  moves: readonly KeyMomentMove[]
  pgn: string | null | undefined
}): number | null {
  const clock = reviewClock(input.pgn, input.moves)
  const moment = keyMoment({
    recorder: true,
    result: input.result,
    userColor: input.userColor,
    chains: input.chains,
    moves: input.moves,
    spent: clock?.spent,
    pgn: input.pgn ?? null,
  })
  return moment ? moment.ply : null
}

export const SCAN_START_MS = 300
export const SCAN_FULL_MS = 2400
export const SCAN_MIN_MS = 700
export const SCAN_REST_MS = 450
export const MARK_DROP_MS = 260
export const SCAN_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)'

export interface ScanTimings {
  start: number
  sweep: number
  rest: number
  drop: number
  stopAt: number
  stopsAt: number
  total: number
}

export function scanTimings(stopPly: number | null, plies: number): ScanTimings {
  const stopAt = stopPly === null || plies <= 0 ? 1 : moveX(stopPly, plies) / 100
  const sweep = Math.max(SCAN_MIN_MS, Math.round(SCAN_FULL_MS * stopAt))
  const stopsAt = SCAN_START_MS + sweep
  return { start: SCAN_START_MS, sweep, rest: SCAN_REST_MS, drop: MARK_DROP_MS, stopAt, stopsAt, total: stopsAt + SCAN_REST_MS }
}

export function sweepProgress(k: number): number {
  const t = Math.max(0, Math.min(1, k))
  return 1 - Math.pow(1 - t, 3)
}

export function sweepTimeShare(f: number): number {
  const x = Math.max(0, Math.min(1, f))
  return 1 - Math.cbrt(1 - x)
}

export function markDropDelay(ply: number, plies: number, t: ScanTimings): number {
  const at = moveX(ply, plies) / 100
  if (at > t.stopAt) return t.sweep + Math.round(t.rest / 3)
  if (t.stopAt <= 0) return 0
  return Math.round(t.sweep * sweepTimeShare(at / t.stopAt))
}

export const RECORDER_SEEN_KEY = 'chessics_review_recorder_seen'
export const RECORDER_SEEN_MAX = 100

export function parseSeen(raw: string | null): string[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-RECORDER_SEEN_MAX) : []
  } catch {
    return []
  }
}

export function withSeen(seen: readonly string[], id: string): string[] {
  return [...seen.filter(x => x !== id), id].slice(-RECORDER_SEEN_MAX)
}

export function shouldPlay(seen: readonly string[], gameId: string, reducedMotion: boolean): boolean {
  return !reducedMotion && !seen.includes(gameId)
}

export function recorderBootScript(): string {
  return `(function(){try{var s=document.currentScript,r=s&&s.parentElement;if(!r)return;var id=r.getAttribute('data-recorder-id');var raw=localStorage.getItem(${JSON.stringify(RECORDER_SEEN_KEY)});var seen=[];try{seen=JSON.parse(raw||'[]')}catch(e){}if(!Array.isArray(seen))seen=[];if(seen.indexOf(id)===-1)r.setAttribute('data-anim',document.documentElement.getAttribute('data-pref-motion')==='reduce'||matchMedia('(prefers-reduced-motion: reduce)').matches?'fade':'pending')}catch(e){}})()`
}
