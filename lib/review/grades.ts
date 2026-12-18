import type { MoveClassification } from '@/lib/supabase/types'
import { MATE_SCORE_CP } from '@/lib/training/grading'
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

export function withGrades<T extends GradableMove>(moves: readonly T[]): T[] {
  return moves.map(m => ({ ...m, classification: gradeMove(m) }))
}

const FAULT = new Set<MoveClassification>(['inaccuracy', 'mistake', 'blunder'])
const SERIOUS = new Set<MoveClassification>(['mistake', 'blunder'])
export const isFault = (grade: MoveClassification | null | undefined) => !!grade && FAULT.has(grade)
export const isSerious = (grade: MoveClassification | null | undefined) => !!grade && SERIOUS.has(grade)
