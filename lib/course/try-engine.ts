import { Chess, type Move } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { lossIn, reading, stands, type Loss } from './why'
import { decidedByRules, MATE_CP, MIN_GRADING_DEPTH, verdictAtDepth, type EngineEval, type GradingEngine } from '../training/grading'

export interface EngineMove {
  from: string
  to: string
  san: string
  fen: string
}

export interface Taking {
  right: boolean
  answer: EngineMove | null
}

export interface TryRead {
  good: boolean | null
  costs: boolean
  misses: boolean
  best: (EngineMove & { leaves: string }) | null
  why: { stands: string; loss: Loss | null;  takingBack: boolean } | null
  reply: EngineMove | null
  taking: Record<string, Taking>
}

export const strikes = (m: EngineMove) => /[x#]/.test(m.san)

export const COSTS_CP = 200
export const WORSE_CP = -50
export const MISSES_CP = 300
const CAP_CP = 1000
const cap = (cp: number) => Math.max(-CAP_CP, Math.min(CAP_CP, cp))

export const NOT_ASKED = "The engine didn't answer, so this is only what the board shows."

const drops = (a: EngineEval, b: EngineEval, by: number) => Math.min(a.depth, b.depth) >= MIN_GRADING_DEPTH && cap(a.cp) - cap(b.cp) >= by
const loses = (a: EngineEval, b: EngineEval) => drops(a, b, COSTS_CP) && b.cp <= WORSE_CP

const shown = (m: Move): EngineMove => ({ from: m.from, to: m.to, san: m.san, fen: m.after })

function first(fen: string, e: EngineEval): EngineMove | null {
  const uci = e.pv?.[0]
  if (!uci) return null
  try {
    return shown(new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }))
  } catch {
    return null
  }
}

function takesBack(reply: EngineMove, next: string | undefined): Move | null {
  if (!reply.san.includes('x') || next?.slice(2, 4) === reply.to) return null
  const cost = (m: Move) => CAPTURE_PIECES[m.piece][1] || 10
  return new Chess(reply.fen).moves({ verbose: true }).filter(m => m.to === reply.to).sort((a, b) => cost(a) - cost(b))[0] ?? null
}

export async function readTry(fenBefore: string, san: string, captures: readonly string[], engine: GradingEngine): Promise<TryRead | null> {
  let played: Move
  try {
    played = new Chess(fenBefore).move(san)
  } catch {
    return null
  }
  const sign = played.color === 'w' ? 1 : -1
  const score = async (fen: string): Promise<(EngineEval & { ruled: boolean }) | null> => {
    const board = new Chess(fen)
    const ruled = decidedByRules(board)
    if (ruled !== null) return { cp: board.turn() === played.color ? -ruled : ruled, depth: MIN_GRADING_DEPTH, ruled: true }
    const e = await engine.evaluate(fen)
    return e && { ...e, cp: e.cp * sign, ruled: false }
  }

  const after = await score(played.after)
  if (!after) return null
  if (after.ruled && after.cp === MATE_CP) return { good: true, costs: false, misses: false, best: null, why: null, reply: null, taking: {} }
  const reply = first(played.after, after)

  const before = await score(fenBefore)
  if (!before) return null

  const taking: TryRead['taking'] = {}
  for (const c of Array.from(new Set(captures))) {
    if (reply?.san === c) {
      taking[c] = { right: true, answer: null }
      continue
    }
    let taken: Move
    try {
      taken = new Chess(played.after).move(c)
    } catch {
      continue
    }
    const e = await score(taken.after)
    const right = e && (loses(before, e) || verdictAtDepth(-after.cp, -e.cp, Math.min(after.depth, e.depth)))
    if (e && right !== null) taking[c] = { right, answer: right ? null : first(taken.after, e) }
  }

  const depth = Math.min(before.depth, after.depth)
  const costs = loses(before, after)
  const misses = !costs && drops(before, after, MISSES_CP)
  const best = costs || misses ? first(fenBefore, before) : null
  let why: TryRead['why'] = null
  if (costs || misses) {
    why = { stands: stands(before.cp, after.cp), loss: costs ? lossIn(fenBefore, san, after.pv ?? []) : null, takingBack: false }
    const back = costs && reply && takesBack(reply, after.pv?.[1])
    const e = back ? await score(back.after) : null
    const loss = back && e && loses(before, e) ? lossIn(fenBefore, san, [after.pv![0], back.lan, ...(e.pv ?? [])]) : null
    if (loss && loss.line.length > 1) why = { ...why, loss, takingBack: true }
  }
  return {
    good: verdictAtDepth(before.cp, after.cp, depth),
    costs,
    misses,
    best: best && { ...best, leaves: reading(before.cp) },
    why,
    reply,
    taking,
  }
}
