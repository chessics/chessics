import { Chess } from 'chess.js'
import { favorableCaptureSentence } from '@/lib/board/played-capture'
import { MATE_SCORE_CP, type Grading } from './grading'
import type { NextResponse } from './api-types'

export type RevealKind =
  | 'correct'
  | 'punish'
  | 'reveal_only'
  | 'shown'

export interface CommitResult {
  correct: boolean | null
  best_move: string | null
  best_move_san: string | null
  root_move_san: string
  root_move_uci: string | null
  eval_cp: number | null
  refutation_evals: number[]
  grading?: Pick<Grading, 'method' | 'chosen_eval_cp' | 'best_eval_cp'>
}

export function atLeastAboutEqual(cp: number): boolean {
  return cp > -50
}

export function standing(cp: number): string {
  if (cp >= MATE_SCORE_CP) return YOU_HAVE_MATE
  if (cp <= -MATE_SCORE_CP) return THEY_HAVE_MATE
  if (cp >= 300) return 'winning'
  if (cp >= 150) return 'clearly better'
  if (cp >= 50) return 'a bit better'
  if (atLeastAboutEqual(cp)) return 'about equal'
  if (cp > -150) return 'a bit worse'
  if (cp > -300) return 'clearly worse'
  return 'losing'
}

export const YOU_HAVE_MATE = 'you have mate'
export const THEY_HAVE_MATE = 'they have mate'

export function isMateStanding(word: string): boolean {
  return word === YOU_HAVE_MATE || word === THEY_HAVE_MATE
}

export type StandingTense = 'present' | 'past' | 'would'

export function standingClause(word: string, tense: StandingTense): string {
  if (isMateStanding(word)) {
    const who = word === YOU_HAVE_MATE ? 'you' : 'they'
    return tense === 'present' ? `${who} have mate` : tense === 'past' ? `${who} had mate` : `${who}'d have mate`
  }
  return tense === 'present' ? `you're ${word}` : tense === 'past' ? `you were ${word}` : `you'd be ${word}`
}

export function afterItWords(before: string, after: string): string {
  return isMateStanding(before) || isMateStanding(after) ? standingClause(after, 'past') : after
}

export function standingDirection(word: string | null): 'up' | 'level' | 'down' {
  if (!word) return 'level'
  if (word === YOU_HAVE_MATE || word.includes('better') || word === 'winning') return 'up'
  if (word === THEY_HAVE_MATE || word.includes('worse') || word === 'losing') return 'down'
  return 'level'
}

export function planReveal(chosenMove: string | null, r: CommitResult): RevealKind {
  if (chosenMove === null) return 'shown'
  if (r.correct === true) return 'correct'
  if (r.root_move_uci && chosenMove.toLowerCase() === r.root_move_uci.toLowerCase()) {
    return 'punish'
  }
  return 'reveal_only'
}

export function nextButtonLabel(upcoming: NextResponse | null): string {
  return upcoming !== null && 'done' in upcoming ? 'Finish session' : 'Next position'
}

export function revealVerdict(kind: RevealKind): string {
  switch (kind) {
    case 'correct':
      return 'That holds.'
    case 'punish':
      return "That's the move you played in the game."
    case 'reveal_only':
      return 'The engine liked a different move.'
    case 'shown':
      return "Here's the answer."
  }
}

export function revealLines(kind: RevealKind, r: CommitResult, chosenSan: string | null = null, consequence: string | null = null): string[] {
  const best = r.best_move_san ?? 'the engine move'
  const lines: string[] = []
  const yours = yourMoveLine(kind, r, chosenSan)
  const engineGraded = r.grading?.method === 'engine' && yours !== null

  const keeps = r.eval_cp === null ? null : keepsWords(r.eval_cp)
  if (kind === 'correct' && engineGraded) lines.push(yours)
  else if (kind === 'correct') lines.push(keeps ? `${best} is the best move here, and it ${keeps}.` : `${best} is the best move here.`)
  else if (engineGraded) lines.push(`The best move was ${best}.`, yours)
  else {
    lines.push(keeps ? `The best move was ${best}, which ${keeps}.` : `The best move was ${best}.`)
    if (yours) lines.push(yours)
  }

  lines.push(consequence ?? gameLine(r))
  return lines
}

export function immediateGameConsequence(fen: string, rootUci: string | null, line: readonly string[]): string | null {
  const replyUci = line[0]
  if (!rootUci || !replyUci) return null
  try {
    const board = new Chess(fen)
    const play = (uci: string) => board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    const root = play(rootUci)
    const reply = play(replyUci)
    return favorableCaptureSentence(root, reply)
  } catch {
    return null
  }
}

function keepsWords(cp: number): string {
  if (cp >= MATE_SCORE_CP) return 'forces mate'
  return cp >= 50 ? `keeps you ${standing(cp)}` : 'keeps the game about equal'
}

const BANDS = [THEY_HAVE_MATE, 'losing', 'clearly worse', 'a bit worse', 'about equal', 'a bit better', 'clearly better', 'winning', YOU_HAVE_MATE]

export function yourMoveLine(kind: RevealKind, r: CommitResult, chosenSan: string | null): string | null {
  const g = r.grading
  if (!chosenSan || !g || kind === 'punish' || kind === 'shown') return null
  if (g.method === 'unavailable') {
    return `The engine couldn't check ${chosenSan} just now, so it isn't marked right or wrong.`
  }
  if (g.method !== 'engine' || g.chosen_eval_cp === null || g.best_eval_cp === null) return null

  const best = r.best_move_san ?? 'the best move'
  const mine = g.chosen_eval_cp
  const top = g.best_eval_cp

  if (r.correct === true) {
    if (mine >= MATE_SCORE_CP) return `${chosenSan} works too: it also forces mate.`
    if (top >= MATE_SCORE_CP) return `${chosenSan} works too: it ${keepsWords(mine)}, though ${best} forces mate.`
    if (mine >= top) return `${chosenSan} works too: the engine rates it at least as well as ${best}.`
    return `${chosenSan} works too: the engine rates it within half a pawn of ${best}.`
  }

  if (r.correct === false) {
    const a = standing(mine)
    const b = standing(top)
    if (BANDS.indexOf(a) < BANDS.indexOf(b)) {
      const after = wouldClause(a)
      const then = isMateStanding(a) || isMateStanding(b) ? wouldClause(b) : b
      return `After ${chosenSan} ${after}; after ${best}, ${then}.`
    }
    return `${chosenSan} also ${keepsWords(mine)}, but ${best} keeps ${top - mine >= 300 ? 'much more' : 'more'} of your edge.`
  }
  return null
}

function wouldClause(word: string): string {
  return word === 'about equal' ? 'the game would be about equal' : standingClause(word, 'would')
}

function gameLine(r: CommitResult): string {
  const after = r.refutation_evals[r.refutation_evals.length - 1]
  const prefix = `In your game you played ${r.root_move_san}`
  if (r.eval_cp === null || after === undefined) return `${prefix}, and things went downhill from there.`
  const from = standing(r.eval_cp)
  const to = standing(after)
  const moves = Math.ceil((r.refutation_evals.length + 1) / 2)
  const within = moves <= 1 ? 'right after' : `within ${moves} moves`
  if (from === to) return `${prefix}, and the position slipped from there.`
  if (isMateStanding(from) || isMateStanding(to)) {
    return `${prefix}: ${standingClause(from, 'past')}, and ${within}, ${standingClause(to, 'past')}.`
  }
  return `${prefix}, and ${within} you went from ${from} to ${to}.`
}

export interface RevealArrow {
  from: string
  to: string
  role: 'held' | 'also_held' | 'mistake' | 'yours' | 'unchecked'
}

export function revealArrows(kind: RevealKind, r: CommitResult, chosenMove: string | null, showGameMove = false): RevealArrow[] {
  const arrows: RevealArrow[] = []
  const split = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) })
  const checked = r.grading?.method === 'engine'
  const isBest = chosenMove !== null && r.best_move !== null && chosenMove.slice(0, 4) === r.best_move.slice(0, 4)

  if ((showGameMove || kind !== 'correct') && r.root_move_uci) arrows.push({ ...split(r.root_move_uci), role: 'mistake' })
  if (kind === 'reveal_only' && chosenMove) arrows.push({ ...split(chosenMove), role: checked ? 'yours' : 'unchecked' })
  if (kind === 'correct' && chosenMove && !isBest) arrows.push({ ...split(chosenMove), role: 'also_held' })
  if (r.best_move) arrows.push({ ...split(r.best_move), role: 'held' })
  return arrows
}

export const ARROW_KEY: Record<RevealArrow['role'], string> = {
  held: 'Best move',
  also_held: 'Your move (also holds)',
  mistake: 'Your game move',
  yours: 'Your move',
  unchecked: 'Your move (not checked by the engine)',
}

export { squaresNamed } from '@/lib/board/squares'

export function evalBarFraction(cpUserPerspective: number): number {
  const cp = Math.max(-1500, Math.min(1500, cpUserPerspective))
  const winChance = 2 / (1 + Math.exp(-0.00368208 * cp)) - 1
  return (1 + winChance) / 2
}
