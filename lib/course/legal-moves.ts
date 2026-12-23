import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'

interface Listed {
  color: 'w' | 'b'
  from: number
  to: number
  piece: PieceSymbol
  captured?: PieceSymbol
  promotion?: PieceSymbol
}

interface Inner {
  _turn: 'w' | 'b'
  _moves(options?: { legal?: boolean; square?: Square }): Listed[]
  _makeMove(move: Listed): void
  _undoMove(): unknown
  _makePretty(move: Listed): Move
  _moveToSan(move: Listed, moves: Listed[]): string
  _isKingAttacked(color: 'w' | 'b'): boolean
}

const inner = (board: Chess) => board as unknown as Inner

const nameOf = (i: number) => ('abcdefgh'[i & 15] + '87654321'[i >> 4]) as Square

export interface BareMove {
  color: 'w' | 'b'
  piece: PieceSymbol
  from: Square
  to: Square
  captured?: PieceSymbol
  promotion?: PieceSymbol
  before: string
  after: string
}

type Wanted = (m: { from: Square; to: Square; piece: PieceSymbol; captured?: PieceSymbol; promotion?: PieceSymbol }) => boolean

function walk(board: Chess, wanted: Wanted, square: Square | undefined, visit: (m: Listed) => boolean | void): void {
  const b = inner(board)
  const us = b._turn
  for (const m of b._moves({ legal: false, square })) {
    if (!wanted({ from: nameOf(m.from), to: nameOf(m.to), piece: m.piece, captured: m.captured, promotion: m.promotion })) continue
    b._makeMove(m)
    const legal = !b._isKingAttacked(us)
    b._undoMove()
    if (legal && visit(m) === false) return
  }
}

export function movesWhere(board: Chess, wanted: Wanted, square?: Square): Move[] {
  const out: Move[] = []
  walk(board, wanted, square, m => void out.push(inner(board)._makePretty(m)))
  return out
}

export function everyMove(board: Chess, wanted: Wanted, test: (m: BareMove) => boolean, square?: Square): boolean {
  const b = inner(board)
  const before = board.fen()
  let all = true
  walk(board, wanted, square, m => {
    b._makeMove(m)
    const after = board.fen()
    b._undoMove()
    all = test({ color: m.color, piece: m.piece, from: nameOf(m.from), to: nameOf(m.to), captured: m.captured, promotion: m.promotion, before, after })
    return all
  })
  return all
}

export function bareMoves(board: Chess, wanted: Wanted, square?: Square): BareMove[] {
  const out: BareMove[] = []
  everyMove(board, wanted, m => (out.push(m), true), square)
  return out
}

export function destinationsFrom(board: Chess, square: Square): Square[] {
  const out = new Set<Square>()
  walk(board, () => true, square, m => void out.add(nameOf(m.to)))
  return Array.from(out)
}

function anyLegal(b: Inner): boolean {
  const us = b._turn
  return b._moves({ legal: false }).some(m => {
    b._makeMove(m)
    const legal = !b._isKingAttacked(us)
    b._undoMove()
    return legal
  })
}

function checkBy(b: Inner, move: Listed): 'check' | 'mate' | null {
  const us = b._turn
  b._makeMove(move)
  const gives = b._isKingAttacked(b._turn) && !b._isKingAttacked(us)
  const mate = gives && !anyLegal(b)
  b._undoMove()
  return mate ? 'mate' : gives ? 'check' : null
}

export function forcedMate(board: Chess): string | null {
  const b = inner(board)
  const checks: Listed[] = []
  for (const move of b._moves({ legal: false })) {
    const does = checkBy(b, move)
    if (does === 'mate') return b._moveToSan(move, b._moves())
    if (does) checks.push(move)
  }
  for (const move of checks) {
    b._makeMove(move)
    const forced = b._moves().every(reply => {
      b._makeMove(reply)
      const mates = b._moves({ legal: false }).some(next => checkBy(b, next) === 'mate')
      b._undoMove()
      return mates
    })
    b._undoMove()
    if (forced) return b._moveToSan(move, b._moves())
  }
  return null
}
