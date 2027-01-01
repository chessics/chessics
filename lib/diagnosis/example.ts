import type { ReportGame } from '@/components/report/ReportView'
import type { CourseMove } from '../course/course'
import { lossesIn } from '../report/headline'
import { blunderReport, type BlunderReport } from '../report/blunder-report'
import { reasonsFrom, type LinesRow } from '../report/blunder-lines'
import { reportBlunders } from './out-of-nowhere'

export const EXAMPLE_INTRO = 'Example report: one player’s 10 games from December 2026. Names are removed.'

type Color = 'white' | 'black'
type Result = 'win' | 'loss' | 'draw'
interface Row extends CourseMove { classification: string | null }

export interface ExampleFixture {
  gameCount: number
  accuracy: number
  games: { id: string; played_at: string; opponent_username: null; result: Result; user_color: Color; opening_name: string | null; rating: number | null; accuracy: number; pgn: string }[]
  blunders: Row[]
  leadMoves: Row[]
  lines: LinesRow[]
}

export interface ExampleReport {
  gameCount: number
  rating: number | null
  accuracy: number
  games: ReportGame[]
  blunders: BlunderReport
}

export function exampleReport(f: ExampleFixture): ExampleReport {
  const named = f.games.map((g, i) => ({ ...g, opponent_username: `Opponent ${i + 1}` }))
  const counted = reportBlunders(named, f.blunders.map((m) => ({ gameId: m.game_id, ply: m.ply_number, san: m.san, fenBefore: m.fen_before, evalBefore: m.eval_before, evalAfter: m.eval_after })))
  const blunders = blunderReport({
    ...counted,
    gameCount: f.gameCount,
    losses: lossesIn(f.games),
    moves: f.leadMoves,
    pgns: new Map(f.games.map((g) => [g.id, g.pgn])),
    chapterLinks: false,
    reasons: reasonsFrom(f.lines, counted.sudden, f.leadMoves),
  })
  if (!blunders) throw new Error('the example has no sudden blunder')
  return {
    gameCount: f.gameCount,
    rating: f.games[f.games.length - 1]?.rating ?? null,
    accuracy: f.accuracy,
    games: named.map((g) => ({ id: g.id, result: g.result, opponent: g.opponent_username, playedAt: g.played_at, accuracy: g.accuracy, evaluated: true, opening: g.opening_name, color: g.user_color })),
    blunders,
  }
}

export const exampleBoard = (r: ExampleReport) => r.blunders.boards[r.blunders.open.keys[0]!] ?? null
