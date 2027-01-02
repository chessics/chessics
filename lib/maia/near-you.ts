import type { HumanScore } from './scores'

export const SHOWN_MODEL = 'maia2-rapid'

export interface Found {
  p: number
  band: number
}

export interface PlayedHere {
  band: number
  better: number
  others: number | null
  you: number
  top: { uci: string; p: number } | null
  rest: number | null
}

const SHOWN_MIN = 0.01

export function found(score: HumanScore | null | undefined, played: string | null): Found | null {
  if (!score || !played || score.model !== SHOWN_MODEL || typeof score.pGood !== 'number') return null
  if (score.bestUci === played) return null
  if (score.goodMoves === 2 && Math.abs(score.pGood - (score.pBest ?? 0) - score.pPlayed) < 1e-6) return null
  return { p: score.pGood, band: score.eloBand }
}

export function playedHere(score: HumanScore | null | undefined, better: string, played: string): PlayedHere | null {
  const near = found(score, played)
  if (!near || !score || score.bestUci !== better) return null
  const some = (p: number) => p >= SHOWN_MIN ? p : null
  const others = (score.goodMoves ?? 1) > 1 ? near.p - score.pBest : 0
  const wrong = score.topUci !== better && score.topUci !== played && score.pBest + score.pTop > near.p + 1e-6
  return {
    band: near.band, better: score.pBest, others: some(others), you: score.pPlayed,
    top: wrong ? { uci: score.topUci, p: score.pTop } : null,
    rest: some(1 - near.p - score.pPlayed - (wrong ? score.pTop : 0)),
  }
}

export const inTen = (p: number) => Math.round(p * 10)

export function shareWords(p: number): string {
  const n = inTen(p)
  return n === 0 ? 'Almost no' : n === 10 ? 'Almost all' : `${n} in 10`
}

export const percent = (p: number) => p < SHOWN_MIN ? '<1%' : p > 0.99 ? '>99%' : `${Math.round(p * 100)}%`

export function players(band: number): string {
  return band <= 0 ? 'players under 1100' : band >= 10 ? 'players over 2000' : 'players near your rating'
}

export function ratings(band: number): string {
  return band <= 0 ? 'under 1100' : band >= 10 ? '2000 or more' : `${1000 + band * 100} to ${1099 + band * 100}`
}
