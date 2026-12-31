import type { MoveClassification } from '@/lib/supabase/types'
import { MATE_SCORE_CP } from '@/lib/training/grading'
import { A_PIECE_HUNG, A_ROOK_HUNG, allowsMateInOne, hadMateInOne, leftToTake, onlyKingAndPawns, type BoardMove } from './board-grade'
import { winChance } from './win-chance'

export const STUDY_BLUNDER = 20
export const STUDY_MISTAKE = 10
export const STUDY_INACCURACY = 5
export const STUDY_EXCELLENT = 2
export const DECIDED_CP = 300

export interface GradableMove {
  ply_number: number
  san: string
  eval_before: number | null
  eval_after: number | null
  classification: MoveClassification | null
}

const held = (cp: number) => winChance(Math.max(-DECIDED_CP, Math.min(DECIDED_CP, cp)))

export function heldLoss(m: GradableMove): number | null {
  if (m.eval_before === null || m.eval_after === null || !Number.isFinite(m.eval_before) || !Number.isFinite(m.eval_after)) return null
  const side = m.ply_number % 2 === 1 ? 1 : -1
  return held(side * m.eval_before) - held(side * m.eval_after)
}

export function gradeMove(m: GradableMove): MoveClassification | null {
  const loss = heldLoss(m)
  if (loss === null) return null
  if (m.san.endsWith('#')) return 'excellent'
  const side = m.ply_number % 2 === 1 ? 1 : -1
  const before = side * m.eval_before!
  const after = side * m.eval_after!
  if (loss >= STUDY_BLUNDER) return 'blunder'
  if (loss >= STUDY_MISTAKE) return 'mistake'
  const full = winChance(before) - winChance(after)
  if (before > -DECIDED_CP && after < DECIDED_CP && full >= STUDY_INACCURACY) return 'inaccuracy'
  const mateInDecidedGame = (before <= -DECIDED_CP && after <= -MATE_SCORE_CP) || (before >= MATE_SCORE_CP && after >= DECIDED_CP)
  if (full >= STUDY_MISTAKE && !mateInDecidedGame) return 'inaccuracy'
  if (m.classification === 'brilliant' && loss < STUDY_EXCELLENT) return 'brilliant'
  if (Math.abs(before) >= DECIDED_CP || Math.abs(after) >= DECIDED_CP) return 'good'
  return loss < STUDY_EXCELLENT ? 'excellent' : 'good'
}

export type Graded<T> = T & {
  miss?: boolean
}

function fullLoss(m: GradableMove): number {
  const side = m.ply_number % 2 === 1 ? 1 : -1
  return winChance(side * m.eval_before!) - winChance(side * m.eval_after!)
}

function provenBlunder(m: GradableMove & Partial<BoardMove>, grade: MoveClassification): boolean {
  const side = m.ply_number % 2 === 1 ? 1 : -1
  if (side * m.eval_before! <= -DECIDED_CP) return false
  if (grade === 'mistake' && side * m.eval_after! <= -MATE_SCORE_CP) return true
  const full = fullLoss(m)
  if (full < STUDY_MISTAKE) return false
  const hung = leftToTake(m)
  return hung >= A_ROOK_HUNG || (hung >= A_PIECE_HUNG && full >= STUDY_BLUNDER)
}

function walkedIntoMate(m: GradableMove & Partial<BoardMove>): boolean {
  const side = m.ply_number % 2 === 1 ? 1 : -1
  const before = side * m.eval_before!
  if (side * m.eval_after! > -MATE_SCORE_CP || before > -DECIDED_CP || before <= -MATE_SCORE_CP) return false
  return onlyKingAndPawns(m) === false && (fullLoss(m) >= STUDY_INACCURACY || allowsMateInOne(m))
}

function isMiss(m: GradableMove & Partial<BoardMove>, theirs: GradableMove | undefined, grade: MoveClassification): boolean {
  if (m.san.endsWith('#')) return false
  const side = m.ply_number % 2 === 1 ? 1 : -1
  const before = side * m.eval_before!
  const after = side * m.eval_after!
  if (after <= -MATE_SCORE_CP) return false
  if (before >= MATE_SCORE_CP && after < MATE_SCORE_CP && !isSerious(grade) && (grade === 'inaccuracy' || hadMateInOne(m))) return true
  const gift = theirs ? heldLoss(theirs) : null
  if (gift === null || gift < STUDY_MISTAKE || !isFault(grade) || fullLoss(m) < STUDY_MISTAKE) return false
  if (held(side * theirs!.eval_before!) - held(after) >= STUDY_INACCURACY) return false
  return leftToTake(m) < A_PIECE_HUNG
}

export function withGrades<T extends GradableMove & Partial<BoardMove>>(moves: readonly T[], engineChoices?: ReadonlySet<number>): Graded<T>[] {
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  return moves.map(m => {
    const grade = gradeMove(m)
    if (grade === null) return { ...m, classification: null }
    if (engineChoices?.has(m.ply_number)) return { ...m, classification: isFault(grade) ? 'good' : grade }
    const theirs = engineChoices?.has(m.ply_number - 1) ? undefined : byPly.get(m.ply_number - 1)
    if (isMiss(m, theirs, grade)) return { ...m, classification: grade, miss: true }
    if (!isFault(grade) && walkedIntoMate(m)) return { ...m, classification: 'inaccuracy' }
    return { ...m, classification: isFault(grade) && grade !== 'blunder' && provenBlunder(m, grade) ? 'blunder' : grade }
  })
}

const FAULT = new Set<MoveClassification>(['inaccuracy', 'mistake', 'blunder'])
const SERIOUS = new Set<MoveClassification>(['mistake', 'blunder'])
export const isFault = (grade: MoveClassification | null | undefined) => !!grade && FAULT.has(grade)
export const isSerious = (grade: MoveClassification | null | undefined) => !!grade && SERIOUS.has(grade)
