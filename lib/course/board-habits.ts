import { Chess, type Move, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { STABLE_CP, toUserEval } from '../chains/stands-alone'
import type { Move as StoredMove } from '../supabase/types'
import { bareMoves, movesWhere, type BareMove } from './legal-moves'
import { mateThreat } from './mate-threat'

type PlayedRow = Pick<StoredMove, 'ply_number' | 'san' | 'fen_before' | 'fen_after'>
type EvaluatedRow = PlayedRow & Pick<StoredMove, 'eval_before' | 'eval_after'>

export type BoardHabit = 'a piece you just moved' | 'what their last move attacks'

function gainFromCapture(move: BareMove, top: boolean): number {
  const captured = CAPTURE_PIECES[move.captured!][1]
  const promotion = move.promotion ? CAPTURE_PIECES[move.promotion][1] - 1 : 0
  const gain = captured + promotion
  if (move.piece === 'k') return gain
  const reply = exchange(move.after, move.to, false)
  if (!top || gain <= reply) return gain - reply
  return gain - uncovered(move, reply)
}

const FILES = 'abcdefgh'

function capturesOn(board: Chess, square: Square): BareMove[] {
  const tf = FILES.indexOf(square[0])
  const tr = Number(square[1])
  const out: BareMove[] = []
  const wanted = (m: { to: Square; captured?: string }) => m.to === square && Boolean(m.captured)
  for (const row of board.board()) {
    for (const p of row) {
      if (!p || p.color !== board.turn()) continue
      const f = FILES.indexOf(p.square[0])
      const r = Number(p.square[1])
      const df = Math.abs(tf - f)
      const dr = Math.abs(tr - r)
      const reach = p.type === 'n' ? df * dr === 2
        : p.type === 'k' ? Math.max(df, dr) === 1
        : p.type === 'p' ? df === 1 && tr - r === (p.color === 'w' ? 1 : -1)
        : p.type === 'r' ? (df === 0) !== (dr === 0)
        : p.type === 'b' ? df === dr && df > 0
        : (df === 0) !== (dr === 0) || (df === dr && df > 0)
      if (!reach) continue
      out.push(...bareMoves(board, wanted, p.square))
    }
  }
  return out
}

function attackedPieces(board: Chess, color: 'w' | 'b'): Square[] {
  const out: Square[] = []
  const enemy = color === 'w' ? 'b' : 'w'
  for (const row of board.board()) {
    for (const p of row) {
      if (p && p.color === color && p.type !== 'k' && board.isAttacked(p.square, enemy)) out.push(p.square)
    }
  }
  return out
}

function uncovered(move: BareMove, floor: number): number {
  const squares = attackedPieces(new Chess(move.after), move.color).filter(square => square !== move.to)
  const board = new Chess(move.after)
  let others: BareMove[] | null = null
  let worst = floor
  squares.forEach(square => {
    if (exchange(move.after, square, false) <= worst) return
    let now = 0
    for (const reply of capturesOn(board, square)) {
      if (!mateThreat(reply.after)) now = Math.max(now, gainFromCapture(reply, false))
    }
    if (now <= worst) return
    others ??= bareMoves(new Chess(move.before), m => m.captured !== 'k' && !(m.from === move.from && m.to === move.to && m.promotion === move.promotion))
    worst = Math.max(worst, now - lostAnyway(square, others))
  })
  return worst
}

function lostAnyway(square: Square, others: readonly BareMove[]): number {
  let least = Infinity
  for (const m of others) {
    least = Math.min(least, exchange(m.after, m.from === square ? m.to : square, false))
    if (least === 0) break
  }
  return least === Infinity ? 0 : least
}

const memo = new Map<string, number>()
const MEMO_MAX = 20_000

function exchange(fen: string, square: Square, top: boolean): number {
  const key = `${top ? 1 : 0}${square}${fen}`
  const known = memo.get(key)
  if (known !== undefined) return known
  const value = computeExchange(fen, square, top)
  if (memo.size >= MEMO_MAX) memo.clear()
  memo.set(key, value)
  return value
}

function computeExchange(fen: string, square: Square, top: boolean): number {
  const board = new Chess(fen)
  const target = board.get(square)
  if (target?.type === 'k' || target?.color === board.turn() || !board.isAttacked(square, board.turn())) return 0
  let best = 0
  for (const move of capturesOn(board, square)) best = Math.max(best, gainFromCapture(move, top))
  return best
}

export function staticExchange(fen: string, square: Square, top = true): number {
  return exchange(fen, square, top)
}

export function exchangeCapture(fen: string, square: Square): Move | null {
  const best = staticExchange(fen, square)
  if (best <= 0) return null
  const board = new Chess(fen)
  const found = capturesOn(board, square).find(move => gainFromCapture(move, true) === best)
  return found ? movesWhere(board, m => m.to === square && m.promotion === found.promotion, found.from)[0] ?? null : null
}

export function captureGain(fen: string, from: Square, to: Square, top = true): number | null {
  const board = new Chess(fen)
  const piece = board.get(from)
  if (!piece || piece.color !== board.turn()) return null
  const [move] = bareMoves(board, m => m.to === to && Boolean(m.captured) && (!m.promotion || m.promotion === 'q'), from)
  return move ? gainFromCapture(move, top) : null
}

export function losablePieces(fen: string): Set<Square> {
  const board = new Chess(fen)
  const loose = new Set<Square>()
  const theirs = board.turn() === 'w' ? 'b' : 'w'
  for (const square of attackedPieces(board, theirs)) {
    if (board.get(square)?.type === 'p') continue
    if (capturesOn(board, square).some(move => gainFromCapture(move, true) >= 2)) loose.add(square)
  }
  return loose
}

function replay(row: PlayedRow): Move | null {
  try {
    const move = new Chess(row.fen_before).move(row.san, { strict: true })
    return move.after === row.fen_after ? move : null
  } catch {
    return null
  }
}

export function wonBy(move: Move): number {
  return (move.captured ? CAPTURE_PIECES[move.captured][1] : 0)
    + (move.promotion ? CAPTURE_PIECES[move.promotion][1] - 1 : 0)
}

export const winsBy = (move: Move): number => wonBy(move) - staticExchange(move.after, move.to, false)

export function leavesMovedPiece(move: Move): boolean {
  return move.piece !== 'p' && move.piece !== 'k' && !new Chess(move.after).isGameOver()
    && staticExchange(move.after, move.to) - wonBy(move) >= 2
}

export function boardHabit(row: EvaluatedRow, previous?: PlayedRow): BoardHabit | null {
  return boardHabitAt(row, previous)?.habit ?? null
}

export function boardHabitAt(row: EvaluatedRow, previous?: PlayedRow): { habit: BoardHabit; square: Square } | null {
  if (row.eval_before === null || row.eval_after === null) return null
  const color = row.ply_number % 2 === 1 ? 'white' : 'black'
  const before = toUserEval(row.eval_before, color)
  if (before < STABLE_CP || before - toUserEval(row.eval_after, color) <= 200) return null

  const move = replay(row)
  if (!move || move.color !== (color === 'white' ? 'w' : 'b') || new Chess(move.after).isGameOver()) return null
  if (leavesMovedPiece(move)) return { habit: 'a piece you just moved', square: move.to }
  const won = wonBy(move)
  const loose = new Set(Array.from(losablePieces(move.after)).filter(s => staticExchange(move.after, s) - won >= 2))
  if (!loose.size || previous?.ply_number !== row.ply_number - 1 || previous.fen_after !== move.before) return null
  if (!replay(previous)) return null

  const fields = move.before.split(' ')
  fields[1] = move.color === 'w' ? 'b' : 'w'
  fields[3] = '-'
  const threatened = losablePieces(fields.join(' '))
  const alreadyLoose = losablePieces(previous.fen_before)
  const ignored = Array.from(loose)
    .filter(square => threatened.has(square) && !alreadyLoose.has(square))
    .sort((a, b) => staticExchange(move.after, b) - staticExchange(move.after, a))
  return ignored.length ? { habit: 'what their last move attacks', square: ignored[0]! } : null
}
