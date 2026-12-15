import { isMateMissWhileWinning } from './pattern-detector.js'
import type { TopLine, TopLinesResult } from './time-floor.js'

const STOCKFISH_URL = process.env.STOCKFISH_URL ?? 'https://chess-api.com/v1'

const PI_API_URL = process.env.STOCKFISH_API_URL ?? null

const IS_LOCAL_ENGINE = PI_API_URL !== null || /127\.0\.0\.1|localhost|192\.168\.|10\./.test(STOCKFISH_URL)
const REQUEST_PACING_MS = IS_LOCAL_ENGINE ? 0 : 400

export const DEFAULT_DEPTH = 15

export function engineLabel(): string {
  const named = process.env.ENGINE_LABEL?.trim()
  if (named) return named
  return PI_API_URL ? `pi:${PI_API_URL}` : STOCKFISH_URL
}

export async function checkEngineHealth(): Promise<{ engine: string; ok: boolean }> {
  if (PI_API_URL) {
    try {
      const res = await fetch(`${PI_API_URL}/health`)
      const body = await res.json() as { ok?: boolean }
      return { engine: `pi:${PI_API_URL}`, ok: res.ok && body.ok === true }
    } catch {
      return { engine: `pi:${PI_API_URL}`, ok: false }
    }
  }
  return { engine: STOCKFISH_URL, ok: true }
}

export type MoveClassification =
  | 'blunder'
  | 'mistake'
  | 'inaccuracy'
  | 'good'
  | 'excellent'
  | 'brilliant'

export interface StockfishResult {
  eval: number
  move: string
  type: 'cp' | 'mate'
  mate?: number
}

export interface EvaluatedMove {
  ply: number
  san: string
  fen_before: string
  fen_after: string
  eval_before: number
  eval_after: number
  eval_delta: number
  classification: MoveClassification
  best_move: string
}

export function classifyMove(delta: number): MoveClassification {
  if (delta > 200) return 'blunder'
  if (delta > 100) return 'mistake'
  if (delta > 50)  return 'inaccuracy'
  if (delta > 10)  return 'good'
  return 'excellent'
}

const RETRY_DELAYS_MS = [2000, 4000, 8000, 16000, 30000]

let sampleResponseLogged = false

export function engineMove(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

export async function evaluatePosition(fen: string, depth = DEFAULT_DEPTH): Promise<StockfishResult> {
  let lastError: Error | null = null

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) {
      await new Promise(r => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]))
    }

    try {
      if (PI_API_URL) {
        const response = await fetch(`${PI_API_URL}/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fen, depth }),
        })

        if (!response.ok) {
          throw new Error(`Pi Stockfish error: ${response.status} ${response.statusText}`)
        }

        const data = await response.json() as {
          eval_cp: number | null
          eval_mate: number | null
          bestmove: string | null
        }

        if (!sampleResponseLogged) {
          console.log('[stockfish] pi sample response:', JSON.stringify(data))
          sampleResponseLogged = true
        }

        if (data.eval_cp === null && data.eval_mate === null) {
          throw new Error(`Pi Stockfish response missing eval: ${JSON.stringify(data).slice(0, 200)}`)
        }

        const whiteToMove = fen.split(' ')[1] !== 'b'
        const sign = whiteToMove ? 1 : -1

        if (data.eval_mate !== null) {
          const mateWhite = data.eval_mate * sign
          const cp = mateWhite > 0 ? 10000 : mateWhite < 0 ? -10000 : (whiteToMove ? -10000 : 10000)
          return { eval: cp, move: engineMove(data.bestmove), type: 'mate', mate: mateWhite }
        }

        return {
          eval: (data.eval_cp ?? 0) * sign,
          move: engineMove(data.bestmove),
          type: 'cp',
          mate: undefined,
        }
      }

      const response = await fetch(STOCKFISH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen, depth }),
      })

      if (!response.ok) {
        throw new Error(`Stockfish API error: ${response.status} ${response.statusText}`)
      }

      const data = await response.json() as Record<string, unknown>

      if (!sampleResponseLogged) {
        console.log('[stockfish] sample response:', JSON.stringify(data))
        sampleResponseLogged = true
      }

      const hasCentipawns = data.centipawns !== undefined && data.centipawns !== null
      const hasEval = typeof data.eval === 'number'
      const isMate = data.type === 'mate' && typeof data.mate === 'number'

      if (!hasCentipawns && !hasEval && !isMate) {
        throw new Error(`Stockfish response missing eval fields: ${JSON.stringify(data).slice(0, 200)}`)
      }

      const evalCp = hasCentipawns
        ? parseInt(String(data.centipawns), 10)
        : Math.round((data.eval as number ?? 0) * 100)

      return {
        eval: evalCp,
        move: engineMove(data.move ?? data.bestMove ?? data.best_move),
        type: ((data.type === 'mate' ? 'mate' : 'cp') as 'cp' | 'mate'),
        mate: data.mate as number | undefined,
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      if (attempt < RETRY_DELAYS_MS.length) {
        console.warn(`[stockfish] attempt ${attempt + 1} failed (${lastError.message.slice(0, 120)}), retrying...`)
      }
    }
  }

  throw lastError ?? new Error('Stockfish evaluation failed')
}

export const TOP_LINES_TIMEOUT_MS = 10_000

export function topLinesSupported(): boolean {
  return PI_API_URL === null && IS_LOCAL_ENGINE
}

export function parseTopLines(data: unknown): TopLine[] | null {
  const lines = (data as { lines?: unknown } | null)?.lines
  if (!Array.isArray(lines)) return null
  const out: TopLine[] = []
  for (const line of lines) {
    const move = (line as { move?: unknown })?.move
    const cp = Number.parseInt(String((line as { centipawns?: unknown })?.centipawns), 10)
    if (typeof move !== 'string' || move.length < 4 || !Number.isFinite(cp)) return null
    out.push({ move, cp })
  }
  return out
}

export async function evaluateTopLines(fen: string, depth = DEFAULT_DEPTH): Promise<TopLinesResult> {
  if (!topLinesSupported()) return { ok: false, reason: 'engine_unsupported' }
  try {
    const response = await fetch(STOCKFISH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, depth, multiPv: 2 }),
      signal: AbortSignal.timeout(TOP_LINES_TIMEOUT_MS),
    })
    if (!response.ok) return { ok: false, reason: 'engine_failed' }
    const lines = parseTopLines(await response.json())
    return lines ? { ok: true, lines } : { ok: false, reason: 'engine_failed' }
  } catch {
    return { ok: false, reason: 'engine_failed' }
  }
}

export function evalConcurrency(
  value: string | undefined = process.env.EVAL_CONCURRENCY,
  local: boolean = IS_LOCAL_ENGINE
): number {
  if (!local) return 1
  const n = Number(value ?? 1)
  return Number.isInteger(n) ? Math.min(Math.max(n, 1), 4) : 1
}

export const OPENING_CACHE_MAX_MOVE = 15
export const OPENING_CACHE_MAX_ENTRIES = 50_000

export function isOpeningFen(fen: string): boolean {
  const move = Number(fen.trim().split(/\s+/)[5])
  return Number.isInteger(move) && move >= 1 && move <= OPENING_CACHE_MAX_MOVE
}

export interface EvalCache {
  get(fen: string): StockfishResult | undefined
  set(fen: string, result: StockfishResult): void
  readonly size: number
}

export function createEvalCache(max = OPENING_CACHE_MAX_ENTRIES): EvalCache {
  const map = new Map<string, StockfishResult>()
  return {
    get: (fen) => map.get(fen),
    set(fen, result) {
      if (!isOpeningFen(fen)) return
      map.delete(fen)
      map.set(fen, result)
      while (map.size > max) {
        const oldest = map.keys().next().value as string
        map.delete(oldest)
      }
    },
    get size() {
      return map.size
    },
  }
}

const openingCache = createEvalCache()

export async function evaluateGame(
  positions: Array<{ ply: number; san: string; fen_before: string; fen_after: string }>,
  evaluate: (fen: string) => Promise<StockfishResult> = evaluatePosition,
  options: { concurrency?: number; cache?: EvalCache | null } = {}
): Promise<EvaluatedMove[]> {
  const concurrency = Math.max(1, Math.floor(options.concurrency ?? evalConcurrency()))
  const shared = options.cache !== undefined
    ? options.cache
    : evaluate === evaluatePosition ? openingCache : null

  const order: string[] = []
  const firstPly = new Map<string, number>()
  positions.forEach((pos, i) => {
    for (const fen of [pos.fen_before, pos.fen_after]) {
      if (!firstPly.has(fen)) {
        firstPly.set(fen, i)
        order.push(fen)
      }
    }
  })

  const evals = new Map<string, StockfishResult>()
  const failures = new Map<string, unknown>()
  let next = 0

  const runOne = async (fen: string) => {
    const hit = shared?.get(fen)
    if (hit) {
      evals.set(fen, hit)
      return
    }
    const result = await evaluate(fen)
    evals.set(fen, result)
    shared?.set(fen, result)
    if (REQUEST_PACING_MS > 0 && evaluate === evaluatePosition) {
      await new Promise(resolve => setTimeout(resolve, REQUEST_PACING_MS))
    }
  }

  const lane = async () => {
    while (failures.size === 0 && next < order.length) {
      const fen = order[next++]
      try {
        await runOne(fen)
      } catch (err) {
        failures.set(fen, err)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, order.length) }, lane))

  if (failures.size > 0) {
    const [fen, err] = [...failures].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))[0]
    const pos = positions[firstPly.get(fen)!]
    const reason = err instanceof Error ? err.message : String(err)
    throw new Error(
      `Engine evaluation failed at ply ${pos.ply} (${pos.san}) of ${positions.length} — game not analysed: ${reason}`
    )
  }

  const results: EvaluatedMove[] = []
  for (const pos of positions) {
    const evalBefore = evals.get(pos.fen_before)!
    const evalAfter = evals.get(pos.fen_after)!

    const isWhiteMove = pos.ply % 2 === 1
    const evalBeforeMover = isWhiteMove ? evalBefore.eval : -evalBefore.eval
    const evalAfterMover = isWhiteMove ? evalAfter.eval : -evalAfter.eval

    const delta = evalBeforeMover - evalAfterMover

    const classification = isMateMissWhileWinning(
      evalBefore.eval,
      evalAfter.eval,
      isWhiteMove ? 'white' : 'black'
    )
      ? classifyMove(0)
      : classifyMove(delta)

    if (results.length < 3) {
      console.log(`[eval] ply=${pos.ply} san=${pos.san} before=${evalBefore.eval} after=${evalAfter.eval} delta=${delta} class=${classification}`)
    }

    results.push({
      ply: pos.ply,
      san: pos.san,
      fen_before: pos.fen_before,
      fen_after: pos.fen_after,
      eval_before: evalBefore.eval,
      eval_after: evalAfter.eval,
      eval_delta: delta,
      classification,
      best_move: evalBefore.move,
    })
  }

  return results
}
