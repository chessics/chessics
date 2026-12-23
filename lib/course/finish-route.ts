import type { CourseAnswer } from './answer'
import type { TryResult } from './finish'
import { commitMs } from './tries'
import { TRY_REF } from './try-ref'

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export interface FinishRequest {
  ref: string
  move: string | null
  ms: number | null
}

export type FinishAnswer = CourseAnswer & { result: TryResult }

export function parseFinishRequest(raw: unknown): FinishRequest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const body = raw as { ref?: unknown; move?: unknown; ms?: unknown }
  const move = body.move === null ? null : typeof body.move === 'string' && UCI.test(body.move) ? body.move : undefined
  if (typeof body.ref !== 'string' || !TRY_REF.test(body.ref) || move === undefined) return null
  return { ref: body.ref, move, ms: commitMs(body.ms) }
}

export const finishBody = (a: CourseAnswer, result: TryResult): FinishAnswer => ({ chapter: a.chapter, rule: a.rule, yours: a.yours, game: a.game, result })
