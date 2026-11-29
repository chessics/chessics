import { Chess } from 'chess.js'
import type { MaterialByPly } from './recorder/types'

export type BoardPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
export type CapturedPieceType = 'q' | 'r' | 'b' | 'n' | 'p'
export type PromoPieceType = 'q' | 'r' | 'b' | 'n'

export const PIECE_VALUE: Record<BoardPieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
}

export const CAPTURED_ORDER: readonly CapturedPieceType[] = ['q', 'r', 'b', 'n', 'p']

export interface PieceCounts {
  q: number
  r: number
  b: number
  n: number
  p: number
}

export interface SideMaterial {
  white: number
  black: number
}

export interface MaterialMove {
  ply_number: number
  san?: string | null
  fen_before?: string | null
  fen_after?: string | null
}

export interface CapturedAtPly {
  material: SideMaterial
  capturedBy: {
    white: PieceCounts
    black: PieceCounts
  }
  promotedBy: {
    white: PieceCounts
    black: PieceCounts
  }
}

interface ParsedPosition {
  material: SideMaterial
  counts: {
    white: PieceCounts
    black: PieceCounts
  }
  turn: 'white' | 'black'
}

const STARTING_COUNTS: PieceCounts = { q: 1, r: 2, b: 2, n: 2, p: 8 }

function zeroCounts(): PieceCounts {
  return { q: 0, r: 0, b: 0, n: 0, p: 0 }
}

function cloneCounts(c: PieceCounts): PieceCounts {
  return { q: c.q, r: c.r, b: c.b, n: c.n, p: c.p }
}

function parsePosition(fen: string | null | undefined): ParsedPosition | null {
  if (typeof fen !== 'string' || fen.trim() === '') return null
  let chess: Chess
  try {
    chess = new Chess(fen)
  } catch {
    return null
  }
  const whiteCounts = zeroCounts()
  const blackCounts = zeroCounts()
  let white = 0
  let black = 0

  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue
      const val = PIECE_VALUE[sq.type]
      if (sq.color === 'w') {
        white += val
        if (sq.type !== 'k') whiteCounts[sq.type] += 1
      } else {
        black += val
        if (sq.type !== 'k') blackCounts[sq.type] += 1
      }
    }
  }

  return {
    material: { white, black },
    counts: { white: whiteCounts, black: blackCounts },
    turn: chess.turn() === 'w' ? 'white' : 'black',
  }
}

function indexMoves(moves: readonly MaterialMove[]): Map<number, MaterialMove> {
  const byPly = new Map<number, MaterialMove>()
  for (const m of moves) {
    byPly.set(m.ply_number, m)
  }
  return byPly
}

function fenAtPly(byPly: Map<number, MaterialMove>, ply: number): string | null | undefined {
  if (!Number.isInteger(ply) || ply < 0) return null
  if (ply === 0) return byPly.get(1)?.fen_before
  return byPly.get(ply)?.fen_after
}

export function materialByPly(moves: readonly MaterialMove[]): MaterialByPly {
  const byPly = indexMoves(moves)
  const cache = new Map<number, SideMaterial | null>()

  return (ply: number): SideMaterial | null => {
    if (!Number.isInteger(ply) || ply < 0 || byPly.size === 0) return null
    if (cache.has(ply)) return cache.get(ply) ?? null
    const parsed = parsePosition(fenAtPly(byPly, ply))
    const result = parsed ? parsed.material : null
    cache.set(ply, result)
    return result
  }
}

function parsePromotionFromSan(san: string | null | undefined): PromoPieceType | null {
  if (typeof san !== 'string') return null
  const match = san.match(/=([QRBN])/i)
  if (!match) return null
  return match[1].toLowerCase() as PromoPieceType
}

function inferPromotionFromFens(
  before: ParsedPosition | null,
  after: ParsedPosition | null,
  fallbackMover: 'white' | 'black'
): { mover: 'white' | 'black'; piece: PromoPieceType } | null {
  if (!before || !after) return null
  const mover = before.turn ?? fallbackMover
  const bCounts = before.counts[mover]
  const aCounts = after.counts[mover]
  if (bCounts.p - aCounts.p !== 1) return null
  const promoTypes: readonly PromoPieceType[] = ['q', 'r', 'b', 'n']
  let gained: PromoPieceType | null = null
  for (const t of promoTypes) {
    const diff = aCounts[t] - bCounts[t]
    if (diff === 1) {
      if (gained !== null) return null
      gained = t
    } else if (diff !== 0) {
      return null
    }
  }
  return gained ? { mover, piece: gained } : null
}

export function capturedPiecesAtPly(
  moves: readonly MaterialMove[],
  ply: number
): CapturedAtPly | null {
  if (!Number.isInteger(ply) || ply < 0 || moves.length === 0) return null
  const byPly = indexMoves(moves)
  const target = parsePosition(fenAtPly(byPly, ply))
  if (!target) return null

  const created = {
    white: cloneCounts(STARTING_COUNTS),
    black: cloneCounts(STARTING_COUNTS),
  }
  const promotedBy = {
    white: zeroCounts(),
    black: zeroCounts(),
  }

  for (let i = 1; i <= ply; i++) {
    const move = byPly.get(i)
    if (!move) continue
    const fallbackMover: 'white' | 'black' = i % 2 === 1 ? 'white' : 'black'
    const promoFromSan = parsePromotionFromSan(move.san)

    if (promoFromSan) {
      promotedBy[fallbackMover][promoFromSan] += 1
      created[fallbackMover][promoFromSan] += 1
      created[fallbackMover].p = Math.max(0, created[fallbackMover].p - 1)
      continue
    }

    if (!move.san) {
      const inferred = inferPromotionFromFens(
        parsePosition(move.fen_before),
        parsePosition(move.fen_after),
        fallbackMover
      )
      if (inferred) {
        promotedBy[inferred.mover][inferred.piece] += 1
        created[inferred.mover][inferred.piece] += 1
        created[inferred.mover].p = Math.max(0, created[inferred.mover].p - 1)
      }
    }
  }

  for (const side of ['white', 'black'] as const) {
    for (const t of ['q', 'r', 'b', 'n'] as const) {
      const extra = target.counts[side][t] - created[side][t]
      if (extra > 0) {
        promotedBy[side][t] += extra
        created[side][t] += extra
        created[side].p = Math.max(0, created[side].p - extra)
      }
    }
  }

  const lostByWhite = zeroCounts()
  const lostByBlack = zeroCounts()
  for (const t of CAPTURED_ORDER) {
    lostByWhite[t] = Math.max(0, created.white[t] - target.counts.white[t])
    lostByBlack[t] = Math.max(0, created.black[t] - target.counts.black[t])
  }

  return {
    material: target.material,
    capturedBy: {
      white: lostByBlack,
      black: lostByWhite,
    },
    promotedBy,
  }
}

export function capturedList(counts: PieceCounts): CapturedPieceType[] {
  const list: CapturedPieceType[] = []
  for (const piece of CAPTURED_ORDER) {
    for (let i = 0; i < counts[piece]; i++) {
      list.push(piece)
    }
  }
  return list
}

const PIECE_WORDS: Record<CapturedPieceType, readonly [singular: string, plural: string]> = {
  q: ['a queen', 'queens'],
  r: ['a rook', 'rooks'],
  b: ['a bishop', 'bishops'],
  n: ['a knight', 'knights'],
  p: ['a pawn', 'pawns'],
}

const COUNT_WORDS: readonly string[] = [
  '',
  'a',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
]

function countPhrase(piece: CapturedPieceType, n: number): string {
  const [singular, plural] = PIECE_WORDS[piece]
  if (n === 1) return singular
  const word = COUNT_WORDS[n] ?? String(n)
  return `${word} ${plural}`
}

export function capturedSentence(who: 'You' | 'Opponent', counts: PieceCounts): string {
  const verb = who === 'You' ? 'have taken' : 'has taken'
  const parts: string[] = []
  for (const piece of CAPTURED_ORDER) {
    const n = counts[piece]
    if (n > 0) parts.push(countPhrase(piece, n))
  }
  if (parts.length === 0) return `${who} ${verb} no pieces.`
  if (parts.length === 1) return `${who} ${verb} ${parts[0]}.`
  const head = parts.slice(0, -1).join(', ')
  const tail = parts[parts.length - 1]
  return `${who} ${verb} ${head} and ${tail}.`
}

export function materialBalanceReceipt(diffForUser: number): string {
  if (diffForUser === 0) return 'Material: even, counted from the board.'
  const signed = diffForUser > 0 ? `+${diffForUser}` : `\u2212${Math.abs(diffForUser)}`
  return `Material: ${signed} for you, counted from the board.`
}
