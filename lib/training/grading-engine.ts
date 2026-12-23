import { stockfish, type Stockfish } from '../engine/stockfish'
import { MATE_CP, MIN_GRADING_DEPTH, SHALLOW_GRADING_DEPTH, type EngineEval, type GradingEngine } from './grading'

export const OWN_ENGINE = 'Stockfish 19 lite'
export const OWN_MOVETIME_MS = 900

export const GRADING_DEPTHS = [18, 14, 12] as const
export const GRADING_THINKING_MS = 100

export const GRADING_BUDGET_MS = 4500
export const GRADING_REQUEST_TIMEOUT_MS = 2000

export function gradingEngineUrl(): string | null {
  return process.env.GRADING_ENGINE_URL?.trim() || null
}

function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  return null
}

export function parseEngineResponse(body: unknown): EngineEval | null {
  if (typeof body !== 'object' || body === null) return null
  const d = body as Record<string, unknown>
  if (d.type === 'error' || d.error) return null

  const depth = num(d.depth)
  if (depth === null || depth < SHALLOW_GRADING_DEPTH) return null

  if (typeof d.debug === 'string' && /\b(lowerbound|upperbound)\b/.test(d.debug)) return null

  const mate = num(d.mate)
  const pv = pvOf(d)
  if (mate !== null && mate !== 0) return { cp: mate > 0 ? MATE_CP : -MATE_CP, depth, ...(pv ? { pv } : {}) }

  const cp = num(d.centipawns)
  if (cp === null) return null
  return { cp: Math.round(cp), depth, ...(pv ? { pv } : {}) }
}

const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/

function pvOf(d: Record<string, unknown>): string[] | null {
  const move = typeof d.move === 'string' && UCI_MOVE.test(d.move) ? d.move : null
  const raw = Array.isArray(d.continuationArr) ? d.continuationArr : []
  const line: string[] = []
  for (const m of raw) {
    if (typeof m !== 'string' || !UCI_MOVE.test(m)) break
    line.push(m)
  }
  if (move && line[0] !== move) line.unshift(move)
  return line.length > 0 ? line : null
}

export function createGradingEngine(
  url: string | null = gradingEngineUrl(),
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
  budgetMs: number = GRADING_BUDGET_MS,
  own: () => Stockfish = stockfish
): GradingEngine {
  const deadline = now() + budgetMs

  if (url === null) {
    return {
      label: OWN_ENGINE,
      evaluate: async fen => {
        const timeoutMs = deadline - now()
        if (timeoutMs <= 0) return null
        return parseEngineResponse(await own().search(fen, { depth: GRADING_DEPTHS[0], movetimeMs: OWN_MOVETIME_MS, timeoutMs }))
      },
    }
  }

  const once = async (fen: string, depth: number): Promise<EngineEval | null> => {
    const remaining = deadline - now()
    if (remaining <= 0) return null
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen, depth, maxThinkingTime: GRADING_THINKING_MS }),
        signal: AbortSignal.timeout(Math.min(GRADING_REQUEST_TIMEOUT_MS, remaining)),
        cache: 'no-store',
      })
      if (!res.ok) return null
      return parseEngineResponse(await res.json())
    } catch {
      return null
    }
  }

  return {
    label: url,
    evaluate: async fen => {
      let deepest: EngineEval | null = null
      for (const depth of GRADING_DEPTHS) {
        const e = await once(fen, depth)
        if (e && e.depth >= MIN_GRADING_DEPTH) return e
        if (e && (!deepest || e.depth > deepest.depth)) deepest = e
      }
      return deepest
    },
  }
}
