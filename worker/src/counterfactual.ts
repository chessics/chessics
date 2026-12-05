import { Chess } from 'chess.js'
import { createHash } from 'node:crypto'
import { MIN_SCORED_PLY, matchesWeightsPin, chunkPositions, toMaiaElo, type MaiaBatchAnswer, type MaiaPosition, type Platform } from './human-scores'

export const ROLLOUTS = 24
export const HORIZON_PLIES = 24
export const TEMPERATURE = 1
export const MIN_ROLLOUT_PLY = MIN_SCORED_PLY
export const END_DEPTH = 15
export const MATE_CP = 10000
export const ROLLOUT_RULE_VERSION = 1

export type Branch = 'held' | 'played'
export type RolloutEnd = 'horizon' | 'checkmate' | 'stalemate' | 'insufficient_material' | 'threefold_repetition' | 'fifty_move' | 'maia_game_over'

export interface Rollout {
  index: number
  moves: string[]
  end: RolloutEnd
  end_cp_white: number
  end_depth: number
}

export interface CounterfactualRecord {
  key: string
  rule_version: number
  root_ply: number
  user_color: 'white' | 'black'
  fen: string
  held_uci: string
  played_uci: string
  ratings: {
    white: number
    black: number
    platform: Platform | 'fixture'
    source: string
    maia_white: number
    maia_black: number
    conversion: string
  }
  model: string
  weights_sha: string
  seed: string
  n: number
  horizon: number
  temperature: number
  end_engine: string
  branches: Record<Branch, Rollout[]>
}

export type Ineligible = 'under_ply_10' | 'no_best_move' | 'same_move' | 'illegal_move' | 'no_rating' | 'game_over'

export interface CounterfactualInput {
  key: string
  fen: string
  root_ply: number
  held_uci: string | null
  played_uci: string | null
  rating_white: number | null
  rating_black: number | null
  platform: Platform | 'fixture'
  rating_source: string
}

function applyUci(fen: string, uci: string): string | null {
  try {
    const c = new Chess(fen)
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    return m ? c.fen() : null
  } catch {
    return null
  }
}

export function eligibility(input: CounterfactualInput): Ineligible | null {
  if (!Number.isInteger(input.root_ply) || input.root_ply < MIN_ROLLOUT_PLY) return 'under_ply_10'
  if (!input.held_uci) return 'no_best_move'
  if (!input.played_uci) return 'illegal_move'
  if (input.held_uci.slice(0, 4) === input.played_uci.slice(0, 4) && (input.held_uci[4] ?? 'q') === (input.played_uci[4] ?? 'q')) return 'same_move'
  for (const r of [input.rating_white, input.rating_black]) {
    if (r === null || !Number.isFinite(r) || r <= 0) return 'no_rating'
  }
  const held = applyUci(input.fen, input.held_uci)
  const played = applyUci(input.fen, input.played_uci)
  if (!held || !played) return 'illegal_move'
  if (boardEnd(new Chess(held)) || boardEnd(new Chess(played))) return 'game_over'
  return null
}

export function baseSeed(key: string): string {
  return createHash('sha256').update(`counterfactual|v${ROLLOUT_RULE_VERSION}|${key}`).digest('hex').slice(0, 16)
}

export function rolloutRng(seed: string, index: number): () => number {
  let a = createHash('sha256').update(`${seed}|${index}`).digest().readUInt32BE(0)
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sample(moves: Array<{ uci: string; p: number }>, r: number, temperature = TEMPERATURE): string {
  if (!(temperature > 0) || !Number.isFinite(temperature)) throw new RangeError('temperature must be positive')
  const live = moves.filter(m => Number.isFinite(m.p) && m.p > 0)
  if (live.length === 0) throw new Error('no move has any probability')
  const w = live.map(m => Math.pow(m.p, 1 / temperature))
  let x = r * w.reduce((s, v) => s + v, 0)
  for (let i = 0; i < live.length; i++) {
    x -= w[i]
    if (x < 0) return live[i].uci
  }
  return live[live.length - 1].uci
}

export type PolicyBatch = (positions: MaiaPosition[]) => Promise<MaiaBatchAnswer | null>

function boardEnd(c: Chess): RolloutEnd | null {
  if (c.isCheckmate()) return 'checkmate'
  if (c.isStalemate()) return 'stalemate'
  if (c.isInsufficientMaterial()) return 'insufficient_material'
  if (c.isThreefoldRepetition()) return 'threefold_repetition'
  if (c.isDraw()) return 'fifty_move'
  return null
}

export class RolloutError extends Error {}

interface Live {
  index: number
  chess: Chess
  rng: () => number
  moves: string[]
  end: RolloutEnd | null
}

export async function playRollouts(opts: {
  startFen: string
  eloWhite: number
  eloBlack: number
  seed: string
  n: number
  horizon: number
  policy: PolicyBatch
  expectModel?: string
}): Promise<{ model: string; rollouts: Array<Omit<Rollout, 'end_cp_white' | 'end_depth'> & { fen: string }> }> {
  const live: Live[] = Array.from({ length: opts.n }, (_, index) => {
    const chess = new Chess(opts.startFen)
    return { index, chess, rng: rolloutRng(opts.seed, index), moves: [], end: boardEnd(chess) }
  })
  let model = opts.expectModel ?? null
  for (let ply = 0; ply < opts.horizon; ply++) {
    const running = live.filter(l => l.end === null)
    if (running.length === 0) break
    const positions = running.map(l => {
      const white = l.chess.turn() === 'w'
      return { fen: l.chess.fen(), elo_self: white ? opts.eloWhite : opts.eloBlack, elo_oppo: white ? opts.eloBlack : opts.eloWhite }
    })
    let at = 0
    for (const chunk of chunkPositions(positions)) {
      const answer = await opts.policy(chunk)
      if (!answer) throw new RolloutError('the Maia batch gave no usable answer')
      if (model !== null && answer.model !== model) throw new RolloutError(`model changed: ${model} -> ${answer.model}`)
      model = answer.model
      for (const res of answer.results) {
        const l = running[at++]
        if ('error' in res) {
          if (res.error === 'game_over') {
            l.end = 'maia_game_over'
            continue
          }
          throw new RolloutError(`Maia item error ${res.error}`)
        }
        const uci = sample(res.moves, l.rng())
        let ok = false
        try {
          ok = !!l.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
        } catch {
          ok = false
        }
        if (!ok) throw new RolloutError(`sampled move is not legal: ${uci}`)
        l.moves.push(uci)
        l.end = boardEnd(l.chess)
      }
    }
  }
  if (model === null) throw new RolloutError('no rollout reached the model')
  return { model, rollouts: live.map(l => ({ index: l.index, moves: l.moves, end: l.end ?? 'horizon', fen: l.chess.fen() })) }
}

export type EndScorer = (fen: string) => Promise<{ cp_white: number; depth: number } | null>

export function rulesScore(fen: string, end: RolloutEnd): { cp_white: number; depth: number } | null {
  if (end === 'checkmate') return { cp_white: new Chess(fen).turn() === 'w' ? -MATE_CP : MATE_CP, depth: 0 }
  if (end === 'stalemate' || end === 'insufficient_material' || end === 'threefold_repetition' || end === 'fifty_move') {
    return { cp_white: 0, depth: 0 }
  }
  return null
}

export function parseShimScore(data: unknown): { cp_white: number; depth: number } | null {
  const d = data as { centipawns?: unknown; depth?: unknown } | null
  if (typeof d?.centipawns === 'string' && !d.centipawns.trim()) return null
  const cp = typeof d?.centipawns === 'string' ? Number(d.centipawns) : d?.centipawns
  if (typeof cp !== 'number' || !Number.isFinite(cp) || Math.abs(cp) > MATE_CP) return null
  if (typeof d?.depth !== 'number' || !Number.isInteger(d.depth) || d.depth < END_DEPTH) return null
  return { cp_white: Math.round(cp), depth: d.depth }
}

export function shimScorer(url: string, fetchImpl: typeof fetch = fetch): EndScorer {
  return async fen => {
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ fen, depth: END_DEPTH }),
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      })
      if (!res.ok) return null
      return parseShimScore(await res.json())
    } catch {
      return null
    }
  }
}

export async function counterfactualFor(
  input: CounterfactualInput,
  deps: { policy: PolicyBatch; score: EndScorer; endEngine: string; n?: number; horizon?: number },
): Promise<CounterfactualRecord | Ineligible> {
  const why = eligibility(input)
  if (why) return why
  const n = deps.n ?? ROLLOUTS
  const horizon = deps.horizon ?? HORIZON_PLIES
  const platform = input.platform
  const conv = (r: number) => (platform === 'fixture' ? Math.round(r) : toMaiaElo(Math.round(r), platform))
  const maiaWhite = conv(input.rating_white as number)
  const maiaBlack = conv(input.rating_black as number)
  const seed = baseSeed(input.key)
  const userColor: 'white' | 'black' = new Chess(input.fen).turn() === 'w' ? 'white' : 'black'

  const branches = {} as Record<Branch, Rollout[]>
  let model: string | undefined
  let weights: string | undefined
  const verifiedPolicy: PolicyBatch = async positions => {
    const answer = await deps.policy(positions)
    if (answer) {
      if (!matchesWeightsPin(answer.model, answer.weights_sha)) throw new RolloutError('unknown weights for replay batch')
      weights = answer.weights_sha
    }
    return answer
  }
  for (const branch of ['held', 'played'] as const) {
    const start = applyUci(input.fen, branch === 'held' ? (input.held_uci as string) : (input.played_uci as string)) as string
    const played = await playRollouts({ startFen: start, eloWhite: maiaWhite, eloBlack: maiaBlack, seed, n, horizon, policy: verifiedPolicy, expectModel: model })
    model = played.model
    const out: Rollout[] = []
    for (const r of played.rollouts) {
      const s = rulesScore(r.fen, r.end) ?? (await deps.score(r.fen))
      if (!s) throw new RolloutError(`no end score for rollout ${r.index} of ${branch}`)
      out.push({ index: r.index, moves: r.moves, end: r.end, end_cp_white: s.cp_white, end_depth: s.depth })
    }
    branches[branch] = out
  }
  if (!weights) throw new RolloutError(`unknown weights for model ${model}`)
  return {
    key: input.key,
    rule_version: ROLLOUT_RULE_VERSION,
    root_ply: input.root_ply,
    user_color: userColor,
    fen: input.fen,
    held_uci: input.held_uci as string,
    played_uci: input.played_uci as string,
    ratings: {
      white: input.rating_white as number,
      black: input.rating_black as number,
      platform,
      source: input.rating_source,
      maia_white: maiaWhite,
      maia_black: maiaBlack,
      conversion: platform === 'fixture' ? 'none (fixture ratings)' : 'toMaiaElo, offset 0 (W1 gate)',
    },
    model: model as string,
    weights_sha: weights,
    seed,
    n,
    horizon,
    temperature: TEMPERATURE,
    end_engine: deps.endEngine,
    branches,
  }
}

export function positionKey(fen: string, heldUci: string, rootSan: string): string {
  return createHash('sha256').update(`${fen}|${heldUci}|${rootSan}`).digest('hex').slice(0, 24)
}
