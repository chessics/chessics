import { SPACING_MS } from '@/lib/training/session'
import { lerp, range, smooth } from './progress'
import proof from './data/proof.json'

const DAY_MS = 24 * 60 * 60 * 1000
export const REVIEW_GAPS = [SPACING_MS.afterMiss / DAY_MS, ...SPACING_MS.afterCorrect.map((ms) => ms / DAY_MS)]
export const CALENDAR_DAYS = 28
export const SPAN = 1770

const [played, reply] = proof.boards[0].line
const held = { from: 'e6', to: 'd5', san: 'Bxd5' }
export const moves = { played, reply, held }

const beats = [
  { home: 0, answer: 44, undo: 130, leave: 165, flight: 110 },
  { home: 435, answer: 470, undo: 530, leave: 550, flight: 110 },
  { home: 855, answer: 885, undo: 945, leave: 965, flight: 110 },
  { home: 1365, answer: 1392, undo: Infinity, leave: Infinity, flight: 0 },
]
export const visits = beats.map((beat, i) => ({
  ...beat,
  day: 1 + REVIEW_GAPS.slice(0, i).reduce((sum, gap) => sum + gap, 0),
  move: i === 0 ? played : held,
}))
const last = visits[SPACING_MS.retireAfterCorrectStreak]

export function returnFrame(pinned: number, enter = 1) {
  const t = range(pinned, 0, 1) * SPAN
  const ease = (a: number, b: number) => smooth(range(t, a, b))
  let i = 0
  while (i + 1 < visits.length && t >= visits[i + 1].home) i++
  const visit = visits[i]
  const next = visits[i + 1]
  const { home, answer, undo, leave, flight } = visit
  const active = t >= answer ? i : i - 1
  const reset = i === 0 ? 148 : undo
  const move = ease(home, answer) - (next ? ease(reset, leave) : 0)
  const arrive = leave + flight
  const lift = next && next.home - flight
  const travel = next ? ease(leave, arrive) - ease(lift, next.home) : 0
  const through = next
    ? lerp(visit.day, next.day - 1, range(t, arrive, lift))
    : lerp(last.day, CALENDAR_DAYS, range(t, 1450, 1610))
  return {
    active, through, travel, target: next?.day ?? last.day,
    knight: i === 0 ? move : 0,
    pawn: ease(53, 87) - ease(130, 148),
    fork: ease(87, 105) - ease(126, 138),
    bishop: i > 0 ? move : 0,
    entry: range(enter, .42, .96),
    clear: range(t, 1430, 1610),
  }
}

export type ReturnFrame = ReturnType<typeof returnFrame>

export function shortFrame(enter: number, vh: number, rowHeight: number) {
  const p = range(enter * vh, rowHeight, Math.max(rowHeight + 1, vh - 64))
  return { ...returnFrame(p), travel: 0 }
}
