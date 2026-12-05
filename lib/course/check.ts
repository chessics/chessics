import { Chess, type Move, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { losablePieces, staticExchange } from './board-habits'
import type { ChapterKey } from './course'
import { mateThreat } from './mate-threat'

export interface HabitCheck {
  repeats: boolean
  sentence: string
}

const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

function play(fen: string, move: { from: string; to: string; promotion?: string } | string): Move | null {
  try {
    return new Chess(fen).move(move)
  } catch {
    return null
  }
}

function wonBy(move: Move): number {
  return (move.captured ? CAPTURE_PIECES[move.captured][1] : 0) + (move.promotion ? CAPTURE_PIECES[move.promotion][1] - 1 : 0)
}

function lossOn(move: Move, square: Square): number {
  return staticExchange(move.after, square) - wonBy(move)
}

const LOOSE = 2

function threatenedBy(fenBefore: string, prevFenBefore: string): Set<Square> {
  const fields = fenBefore.split(' ')
  fields[1] = fields[1] === 'w' ? 'b' : 'w'
  fields[3] = '-'
  const threatened = losablePieces(fields.join(' '))
  const already = losablePieces(prevFenBefore)
  return new Set(Array.from(threatened).filter(s => !already.has(s)))
}

function pieceOn(fen: string, square: Square): string {
  const p = new Chess(fen).get(square)
  return p ? NAMES[p.type] : 'piece'
}

export interface CheckInput {
  key: ChapterKey
  fenBefore: string
  prevFenBefore: string | null
  move: { from: string; to: string; promotion?: string } | string
}

export function checkMove({ key, fenBefore, prevFenBefore, move }: CheckInput): HabitCheck | null {
  const played = play(fenBefore, move)
  if (!played) return null
  const san = played.san
  if (key === 'mate') {
    const threat = mateThreat(played.after)
    if (!threat) return { repeats: false, sentence: `After ${san} they have no mate in one, and no check that leads to mate on their next move.` }
    return threat.endsWith('#')
      ? { repeats: true, sentence: `After ${san} they mate with ${threat}.` }
      : { repeats: true, sentence: `After ${san} they can force mate, starting with ${threat}.` }
  }
  if (key === 'moved') {
    const name = NAMES[played.piece]
    if (played.piece === 'p') return { repeats: false, sentence: `${san} moves a pawn, not a piece.` }
    if (played.piece === 'k') return { repeats: false, sentence: `${san} moves your king, which can't be taken.` }
    const to = played.to as Square
    const loss = lossOn(played, to)
    if (loss >= LOOSE) return { repeats: true, sentence: `After ${san} they can win material by taking your ${name} on ${to}.` }
    if (loss >= 1) return { repeats: false, sentence: `After ${san} they can take your ${name} on ${to}, and you come out a pawn down.` }
    return { repeats: false, sentence: `After ${san} they can't win material by taking your ${name} on ${to}.` }
  }
  if (!prevFenBefore) return { repeats: false, sentence: `Their last move isn't stored, so ${san} can't be checked against it.` }
  const threatened = Array.from(threatenedBy(fenBefore, prevFenBefore)).map(sq => (sq === played.from ? (played.to as Square) : sq))
  const losses = threatened.map(sq => [sq, lossOn(played, sq)] as const)
  const left = losses.filter(([, v]) => v >= LOOSE).map(([sq]) => sq).sort()
  if (left.length) {
    const square = left[0]
    return { repeats: true, sentence: `After ${san} they can still win material by taking your ${pieceOn(played.after, square)} on ${square}, which their last move put in danger.` }
  }
  const pawn = losses.filter(([, v]) => v >= 1).map(([sq]) => sq).sort()[0]
  if (pawn) return { repeats: false, sentence: `After ${san} they can take your ${pieceOn(played.after, pawn)} on ${pawn}, which their last move put in danger, and you come out a pawn down.` }
  return { repeats: false, sentence: `After ${san} they can't win material by taking anything their last move put in danger.` }
}
