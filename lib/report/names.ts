import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { clockAtPly, pgnSanMoves, pgnTimeControl } from '../clock'
import { boardHabitAt, losablePieces, staticExchange } from '../course/board-habits'
import { chapterOf, costlyMove, type ChapterKey, type CourseMove } from '../course/course'
import { mateThreat } from '../course/mate-threat'
import { asGoodAsBest, takenRightly } from '../course/proven'
import { moveNumber, type InstanceFacts } from '../diagnosis/finding'

export type Happened = ChapterKey | 'guard' | 'pin'

export type BoardFact =
  | { kind: 'mate';  reply: string;  moves?: number }
  | {
      kind: Exclude<Happened, 'mate'>
      piece: PieceSymbol
      square: Square
      taker: PieceSymbol
      takerFrom: Square
    }

const rowKey = (gameId: string, ply: number) => `${gameId}:${ply}`
export const PIECE: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export function rowsByPly(moves: readonly CourseMove[] | null): Map<string, CourseMove> {
  return new Map((moves ?? []).map((m) => [rowKey(m.game_id, m.ply_number), m]))
}

function leadRow(lead: InstanceFacts, rows: ReadonlyMap<string, CourseMove>): CourseMove | null {
  const row = rows.get(rowKey(lead.gameId, lead.rootPly))
  return row && row.san === lead.rootSan && row.fen_before === lead.fenBefore ? row : null
}

function play(fen: string, san: string): Move | null {
  try {
    return new Chess(fen).move(san, { strict: true })
  } catch {
    return null
  }
}

export function covers(board: Chess, from: Square, to: Square): boolean {
  const p = board.get(from)
  if (!p || from === to) return false
  const df = to.charCodeAt(0) - from.charCodeAt(0)
  const dr = Number(to[1]) - Number(from[1])
  const [f, r] = [Math.abs(df), Math.abs(dr)]
  if (p.type === 'n') return f * r === 2
  if (p.type === 'k') return Math.max(f, r) === 1
  if (p.type === 'p') return f === 1 && dr === (p.color === 'w' ? 1 : -1)
  const straight = f === 0 || r === 0
  if (straight ? p.type === 'b' : f !== r || p.type === 'r') return false
  for (let i = 1; i < Math.max(f, r); i++) {
    const between = String.fromCharCode(from.charCodeAt(0) + Math.sign(df) * i) + (Number(from[1]) + Math.sign(dr) * i)
    if (board.get(between as Square)) return false
  }
  return true
}

function guardLeft(move: Move): Square | null {
  const before = new Chess(move.before)
  if (before.inCheck()) return null
  const fields = move.before.split(' ')
  fields[1] = move.color === 'w' ? 'b' : 'w'
  fields[3] = '-'
  const already = losablePieces(fields.join(' '))
  const won = (move.captured ? CAPTURE_PIECES[move.captured][1] : 0) + (move.promotion ? CAPTURE_PIECES[move.promotion][1] - 1 : 0)
  return (
    Array.from(losablePieces(move.after))
      .filter((s) => s !== move.to && !already.has(s) && staticExchange(move.after, s) - won >= 2 && covers(before, move.from, s))
      .sort((a, b) => staticExchange(move.after, b) - staticExchange(move.after, a))[0] ?? null
  )
}

function takenBy(row: CourseMove, next: CourseMove | undefined, square: Square, lead: InstanceFacts): Move | null {
  if (!next || next.fen_before !== row.fen_after) return null
  const move = play(next.fen_before, next.san)
  return move?.captured && move.to === square && asGoodAsBest(row, next, lead.userColor) ? move : null
}

export function boardFact(lead: InstanceFacts, rows: ReadonlyMap<string, CourseMove>): BoardFact | null {
  const row = leadRow(lead, rows)
  if (!row || !costlyMove(row, lead.userColor)) return null
  const previous = rows.get(rowKey(lead.gameId, lead.rootPly - 1))
  const next = rows.get(rowKey(lead.gameId, lead.rootPly + 1))
  const key = chapterOf(row, previous, lead.userColor)
  if (key === 'mate') return { kind: 'mate', reply: mateThreat(row.fen_after)! }
  if (key && !takenRightly(key, row, previous, next, lead.userColor)) return null
  const move = play(row.fen_before, row.san)!
  const square = key ? boardHabitAt(row, previous)!.square : guardLeft(move)
  if (!square) return null
  const taker = takenBy(row, next, square, lead)
  const piece = new Chess(move.after).get(square)
  if (!taker || !piece) return null
  return {
    kind: key ?? 'guard',
    piece: piece.type,
    square,
    taker: taker.piece,
    takerFrom: taker.from,
  }
}

const bareSan = (san: string) => san.replace(/[+#!?]+$/, '')

export function boardCaption(lead: InstanceFacts, fact: BoardFact | null, why = ''): string {
  const move = `Move ${moveNumber(lead.rootPly)}: ${lead.rootSan}`
  if (!fact) return why ? `${move}. ${why}` : move
  if (fact.kind === 'mate') return `${move}. Your opponent could play ${bareSan(fact.reply)}, ${fact.reply.endsWith('#') ? 'checkmate' : (fact.moves ?? 2) > 2 ? `with checkmate in ${fact.moves} moves` : 'with checkmate next move'}.`
  return `${move}. The ${PIECE[fact.taker]} on ${fact.takerFrom} could take your ${PIECE[fact.piece]} on ${fact.square}.`
}

export const LOW_CLOCK_MS = 30_000
export const CLOCK_BASE_MS = 180_000

export function leadFacts(leads: readonly InstanceFacts[], moves: readonly CourseMove[] | null): Map<InstanceFacts, BoardFact> {
  const rows = rowsByPly(moves)
  return new Map(leads.flatMap((lead) => {
    const fact = boardFact(lead, rows)
    return fact ? [[lead, fact] as const] : []
  }))
}

export function leadClocks(leads: readonly InstanceFacts[], pgns: ReadonlyMap<string, string | null | undefined>): Map<string, number> {
  const out = new Map<string, number>()
  for (const lead of leads) {
    const pgn = pgns.get(lead.gameId)
    if (!pgn || (pgnTimeControl(pgn)?.baseMs ?? 0) < CLOCK_BASE_MS) continue
    if (bareSan(pgnSanMoves(pgn)[lead.rootPly - 1] ?? '') !== bareSan(lead.rootSan)) continue
    const ms = clockAtPly(pgn, lead.rootPly)[lead.userColor]
    if (ms !== null) out.set(lead.gameId, ms)
  }
  return out
}
