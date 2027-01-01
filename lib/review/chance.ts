import { Chess } from 'chess.js'
import { gradeMove, heldLoss, isFault, withGrades } from './grades'
import { winChance } from './win-chance'

export type Answer = 'took' | 'miss' | 'blunder'
export interface Checked { before: string; gift: string; fen: string; level: number; moves: Record<string, [number, string]> }

export function answerTo({ before, gift, fen, level, moves }: Checked, uci: string): Answer | null {
  const play = (from: string, move: string) => new Chess(from).move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
  const best = Math.max(...Object.values(moves).map(([cp]) => cp))
  const theirs = play(before, gift), mine = play(fen, uci)
  const [, graded] = withGrades([
    { ply_number: 2, san: theirs.san, eval_before: level, eval_after: best, classification: null, fen_before: before },
    { ply_number: 3, san: mine.san, eval_before: best, eval_after: mine.san.endsWith('#') ? 10000 : moves[uci]![0], classification: null, fen_before: fen },
  ])
  if (graded!.miss) return 'miss'
  return graded!.classification === 'blunder' ? 'blunder' : isFault(graded!.classification) ? null : 'took'
}
export const isGift = (c: Checked) => gradeMove({ ply_number: 2, san: '', eval_before: c.level, eval_after: Math.max(...Object.values(c.moves).map(([cp]) => cp)), classification: null }) === 'blunder'

export function room(c: Checked, uci: string): number {
  const cp = c.moves[uci]![0]
  const line = heldLoss({ ply_number: 3, san: '', eval_before: c.level, eval_after: cp, classification: null })! - 5
  return Math.min(Math.abs(line), cp >= 10000 ? 99 : Math.abs(winChance(cp) - winChance(300)))
}
