import { COACH_ANSWER_KEYS, coachAnswer, type CoachAnswer } from './landing-coach'
import { LANDING_ANSWER_KEYS, type LandingAnswer } from './landing-lesson'
import { TRY_REF } from './try-ref'

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export type LandingRequest = { kind: 'try'; ref: string; move: string | null } | { kind: 'coach'; step: number; action: 'stop' | 'next' }

export function parseLandingRequest(raw: unknown): LandingRequest | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const body = raw as { kind?: unknown; ref?: unknown; move?: unknown; step?: unknown; action?: unknown }
  if (body.kind === 'try') {
    const move = body.move === null ? null : typeof body.move === 'string' && UCI.test(body.move) ? body.move : undefined
    if (typeof body.ref !== 'string' || !TRY_REF.test(body.ref) || move === undefined) return null
    return { kind: 'try', ref: body.ref, move }
  }
  if (body.kind === 'coach') {
    if (typeof body.step !== 'number' || !Number.isInteger(body.step) || body.step < 0 || body.step > 20) return null
    if (body.action !== 'stop' && body.action !== 'next') return null
    return { kind: 'coach', step: body.step, action: body.action }
  }
  return null
}

function pick<T extends object>(o: T, keys: readonly (keyof T)[]): T {
  const out = {} as T
  for (const k of keys) out[k] = o[k]
  return out
}

export function landingAnswerBody(a: LandingAnswer): LandingAnswer {
  return pick(a, LANDING_ANSWER_KEYS)
}

export function coachBody(step: number, action: 'stop' | 'next'): CoachAnswer | null {
  const a = coachAnswer(step, action)
  return a ? pick(a, COACH_ANSWER_KEYS) : null
}
