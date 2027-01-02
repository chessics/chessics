import { parseTimeControl, pgnHeader } from '../clock'
import type { Move } from '../supabase/types'
import { cost, poolOf } from './played-like-features'
import coefficients from './played-like.json'

export type PlayedLike =
  | { rating: number; low: number; high: number; scale: 'chess_com' | 'lichess'; pool: 'bullet' | 'blitz' | 'rapid' | 'daily' }
  | { none: 'short' | 'unscored' | 'unsupported' | 'unrated' }

type Input = {
  moves: readonly Pick<Move, 'ply_number' | 'san' | 'fen_before' | 'fen_after' | 'eval_before' | 'eval_after'>[]
  color: 'white' | 'black'
  pgn: string | null
  timeControl: string | null
  rating: number | null
  platform: string
}

const HIGH = {
  chess_com: { bullet: 70, blitz: 30, rapid: 45, per1000: 55 },
  lichess: { bullet: 20, blitz: 20, rapid: 20, per1000: 0 },
}
export const TOP = { chess_com: 2000, lichess: 2400 }

const initial = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
const round = (value: number) => Math.max(0, 50 * Math.round(value / 50))

type Model = typeof coefficients.chess_com

function dot(features: number[], coefficients: number[]) {
  return coefficients.reduce((sum, w, i) => sum + features[i] * w, 0)
}

function percentileZ(value: number, cuts: number[]) {
  if (value <= cuts[0]) return -3
  for (let i = 1; i < cuts.length; i++) {
    if (value < cuts[i]) {
      const t = (value - cuts[i - 1]) / (cuts[i] - cuts[i - 1])
      return -3 + 6 * (i - 1 + t) / (cuts.length - 1)
    }
  }
  return 3
}

function form(model: Model, x: number[], loss: number) {
  const residual = (dot(x, model.mu) - Math.sqrt(loss)) / Math.exp(dot(x, model.sd))
  return percentileZ(residual, model.cut)
}

export function playedLike({ moves, color, timeControl, platform, pgn, rating }: Input): PlayedLike {
  if (platform !== 'chess_com' && platform !== 'lichess') return { none: 'unsupported' }
  if (rating === null || !Number.isFinite(rating) || rating <= 0) return { none: 'unrated' }
  if (rating >= TOP[platform]) return { none: 'unsupported' }
  const header = (key: string) => pgn ? pgnHeader(pgn, key) : null
  const variant = header('Variant')
  if ((variant && variant.toLowerCase() !== 'standard') || header('SetUp') === '1' || header('FEN')) {
    return { none: 'unsupported' }
  }
  const time = parseTimeControl(timeControl ?? header('TimeControl'))
  const pool = time && poolOf(platform, time)
  if (!pool || (moves.length && !moves[0].fen_before.startsWith(initial + ' '))) return { none: 'unsupported' }
  if (moves.some((m, i) => !Number.isFinite(m.eval_before) || !Number.isFinite(m.eval_after) || m.ply_number !== i + 1)) {
    return { none: 'unscored' }
  }
  if (moves.length < 2 * coefficients.minimum) return { none: 'short' }
  const positions = new Set(moves.map(m => m.fen_before.split(' ', 4).join(' ')))
  if (positions.size * 4 < moves.length) return { none: 'short' }

  const { value, n } = cost(moves, color, coefficients.weights)
  const r = (Math.max(platform === 'lichess' ? 600 : 200, Math.min(2400, rating)) - 1300) / 1000
  const m = Math.log(Math.max(10, Math.min(80, n)) / 30)
  const a = Number(pool === 'bullet'), b = Number(pool === 'rapid')
  const x = [1, r, m, a, b, r * r, m * m, r * m, a * r, b * r, Number(color === 'black')]
  const z = form(coefficients[platform], x, value)
  const center = rating + 200 * z - HIGH[platform][pool] - HIGH[platform].per1000 * r
  const width = Math.max(25, dot([1, r, m, z, z * z], coefficients[platform].width))
  return { rating: round(center), low: round(center - width), high: round(center + width), scale: platform, pool }
}
