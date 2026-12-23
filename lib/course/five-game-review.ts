import { Chess, type Move } from 'chess.js'
import { isFiniteCp } from '../eval-cp'
import type { Game } from '../supabase/types'
import { boardHabit, exchangeCapture, leavesMovedPiece } from './board-habits'
import { chapterOf, sortGames, type CourseMove } from './course'
import { mateThreat } from './mate-threat'
import { explainDoubt, plainLine, type Doubt } from './verified-cases'

type Header = Pick<Game, 'id' | 'played_at' | 'user_color' | 'time_control'>
export type ReviewGame = Header & {
  pgn?: string | readonly string[] | null
  evals?: ReadonlyArray<Pick<CourseMove, 'ply_number' | 'fen_before' | 'eval_before' | 'eval_after'>> | null
}

export interface Occurrence {
  ply: number
  san: string
  fen_before: string
  fen_after: string
  captureSan: string
  line: string[]
}

export interface UncountedMove extends Occurrence {
  why: Exclude<Doubt, 'exchange'> | 'winning' | 'unconfirmed'
}

type Slot = {
  status: 'scanned' | 'partial'
  game: Header
  eligibleMoves: number
  occurrences: Occurrence[]
  uncounted: UncountedMove[]
} | {
  status: 'pending'
  game: null
  eligibleMoves: 0
  occurrences: []
  uncounted: []
}

interface ReviewInput {
  practiceFinishedAt: string
  games: readonly ReviewGame[]
  habit: 'moved'
}

function replayAll(record: string): { board: Chess; moves: Move[] } | null {
  const board = new Chess()
  try {
    board.loadPgn(record)
    return { board, moves: board.history({ verbose: true }) }
  } catch {
    return null
  }
}

function scan({ pgn, evals: evalRows, id, played_at, user_color, time_control }: ReviewGame): Slot {
  const game = { id, played_at, user_color, time_control }
  const slot: Slot = { status: 'partial', game, eligibleMoves: 0, occurrences: [], uncounted: [] }
  const records = typeof pgn === 'string' ? [pgn] : pgn ?? []
  if (!user_color || !records.some(r => r.trim())) return slot
  const moves: Move[] = []
  for (const record of records) {
    const read = replayAll(record)
    if (!read) {
      if (typeof pgn === 'string') return slot
      continue
    }
    moves.push(...read.moves)
    const { board } = read
    const headers = board.header()
    if (typeof pgn === 'string' && read.moves.length >= 2 && read.moves[0].before === new Chess().fen()
      && (!headers.PlyCount || Number(headers.PlyCount) === read.moves.length)
      && (!headers.CurrentPosition || headers.CurrentPosition === board.fen())
      && (board.isGameOver() || /(?:1-0|0-1|1\/2-1\/2)\s*$/.test(pgn))) {
      slot.status = 'scanned'
    }
  }

  const evals = new Map((evalRows ?? []).map(row => [row.ply_number, row]))
  for (const move of moves) {
    if (move.color !== user_color[0] || move.piece === 'p' || move.piece === 'k') continue
    slot.eligibleMoves++
    if (!leavesMovedPiece(move) || mateThreat(move.after)) continue
    const fullMove = Number(move.before.split(' ')[5])
    const ply = fullMove * 2 - (move.color === 'w' ? 1 : 0)
    const at = { ply, san: move.san, fen_before: move.before, fen_after: move.after }
    const stored = evals.get(ply)
    const row = stored?.fen_before === move.before && isFiniteCp(stored.eval_before) && isFiniteCp(stored.eval_after)
      ? { ...stored, game_id: id, san: move.san, fen_after: move.after } : null
    if (row && boardHabit(row) !== 'a piece you just moved') continue
    const doubt = explainDoubt(move.before, move.lan)
    if (doubt && doubt.doubt !== 'exchange') {
      const line = doubt.line.map(m => m.san)
      slot.uncounted.push({ ...at, why: doubt.doubt, captureSan: line[0], line })
      continue
    }
    const capture = exchangeCapture(move.after, move.to)
    if (!capture) throw Error('Missing capture for a positive exchange')
    const hit = { ...at, captureSan: capture.san, line: [capture.san, ...plainLine(capture.after, move.to).line.map(m => m.san)] }
    if (!row) slot.uncounted.push({ ...hit, why: 'unconfirmed' })
    else if (chapterOf(row, undefined, user_color) === 'moved') slot.occurrences.push(hit)
    else slot.uncounted.push({ ...hit, why: 'winning' })
  }
  return slot
}

function scanSafely(game: ReviewGame): Slot {
  try {
    return scan(game)
  } catch (error) {
    console.error('[course] review game:', error instanceof Error ? error.message : 'failed')
    const { id, played_at, user_color, time_control } = game
    return { status: 'partial', game: { id, played_at, user_color, time_control }, eligibleMoves: 0, occurrences: [], uncounted: [] }
  }
}

export function fiveGameReview({ practiceFinishedAt, games, habit }: ReviewInput) {
  const cutoff = Date.parse(practiceFinishedAt)
  if (!Number.isFinite(cutoff)) throw new RangeError('Invalid practice date')
  const seen = new Set<string>()
  const slots: Slot[] = []
  const totals = { eligibleMoves: 0, occurrences: 0, gamesWithOccurrence: 0, uncounted: 0 }
  for (const game of sortGames(games.filter(g => g.played_at && Date.parse(g.played_at) > cutoff))) {
    if (seen.has(game.id)) continue
    seen.add(game.id)
    const slot = scanSafely(game)
    slots.push(slot)
    totals.eligibleMoves += slot.eligibleMoves
    totals.occurrences += slot.occurrences.length
    totals.uncounted += slot.uncounted.length
    if (slot.occurrences.length) totals.gamesWithOccurrence++
    if (slots.length === 5) break
  }
  while (slots.length < 5) slots.push({ status: 'pending', game: null, eligibleMoves: 0, occurrences: [], uncounted: [] })
  return { habit, slots, totals }
}

export type FiveGameReview = ReturnType<typeof fiveGameReview>
