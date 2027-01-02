import type { Game, Move } from '../supabase/types'
import { playedLike, type PlayedLike } from './played-like'

export type Estimate = Extract<PlayedLike, { rating: number }>

const SPAN = 1200

export const isEstimate = (p: PlayedLike | null): p is Estimate => p !== null && 'rating' in p

type Rated = Pick<Game, 'user_color' | 'pgn' | 'time_control' | 'platform' | 'user_rating_at_time' | 'opponent_rating_at_time'>
export function estimatesOf(game: Rated, moves: readonly Move[]) {
  const side = (who: 'white' | 'black', rating: number | null) => playedLike({ moves, color: who, rating, pgn: game.pgn, timeControl: game.time_control, platform: game.platform })
  const color = game.user_color
  return { you: color && side(color, game.user_rating_at_time), opponent: color && side(color === 'white' ? 'black' : 'white', game.opponent_rating_at_time), rating: game.user_rating_at_time }
}

export const estimateFigure = (e: Estimate) => String(e.rating)
export const estimateRange = (e: Estimate) => `${e.low}–${e.high}`
export const estimateNote = (e: Estimate) => `A rough guess from one game, compared with ${e.scale === 'lichess' ? 'Lichess' : 'Chess.com'} ${e.pool} players at your rating.`

export function estimateSentence(e: Estimate, rating: number | null): string {
  const played = `You played like ${e.rating}, and it could be anywhere from ${e.low} to ${e.high}.`
  return rating ? `${played} Your rating was ${rating}.` : played
}

export interface Ruler { from: number; to: number; band: [number, number]; mark: number; rating: number | null; hundreds: number[]; labels: Array<[value: number, at: number]> }

export function estimateRuler(e: Estimate, rating: number | null): Ruler {
  const values = [e.low, e.high, ...(rating ? [rating] : [])]
  let from = Math.min(...values) - 100, to = Math.max(...values) + 100
  const spare = Math.max(0, SPAN - (to - from))
  from = Math.floor((from - spare / 2) / 100) * 100
  to = Math.ceil((to + spare / 2) / 100) * 100
  if (from < 0) { to -= from; from = 0 }
  const at = (value: number) => (value - from) / (to - from) * 100
  const hundreds = Array.from({ length: (to - from) / 100 + 1 }, (_, i) => from + i * 100)
  return {
    from, to, hundreds, band: [at(e.low), at(e.high)], mark: at(e.rating), rating: rating ? at(rating) : null,
    labels: hundreds.filter(v => v % 500 === 0 && Math.abs(at(v) - at(e.rating)) > 13).map(v => [v, at(v)]),
  }
}
