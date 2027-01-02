import type { Chess } from 'chess.js'

export type Side = 'white' | 'black'

export const other = (s: Side): Side => (s === 'white' ? 'black' : 'white')

export const sideToMove = (fen: string): Side => (fen.split(' ')[1] === 'b' ? 'black' : 'white')

export const MAX_MOVE_MS = 86_400_000

export const OUTCOMES = ['win_mate', 'loss_mate', 'draw_stalemate', 'draw_repetition', 'draw_fifty', 'draw_material'] as const
export type Outcome = (typeof OUTCOMES)[number]

export function ruleOutcome(chess: Chess, userColor: Side): Outcome | null {
  if (chess.isCheckmate()) return sideToMove(chess.fen()) === userColor ? 'loss_mate' : 'win_mate'
  if (chess.isStalemate()) return 'draw_stalemate'
  if (chess.isInsufficientMaterial()) return 'draw_material'
  if (chess.isThreefoldRepetition()) return 'draw_repetition'
  if (chess.isDraw()) return 'draw_fifty'
  return null
}

export const OUTCOME_WORDS: Record<Outcome, { result: string; how: string }> = {
  win_mate: { result: 'You won', how: 'Checkmate' },
  loss_mate: { result: 'You lost', how: 'Checkmate' },
  draw_stalemate: { result: 'A draw', how: 'Stalemate' },
  draw_repetition: { result: 'A draw', how: 'Same position three times' },
  draw_fifty: { result: 'A draw', how: 'Fifty moves with no capture or pawn move' },
  draw_material: { result: 'A draw', how: 'Too few pieces left to mate' },
}
