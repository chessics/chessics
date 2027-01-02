import { Chess } from 'chess.js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_DEPTH, engineLabel, topLinesSupported } from './stockfish.js'

export const MIN_SCORED_PLY = 10
export const GATED_CLASSIFICATIONS: ReadonlySet<string> = new Set(['inaccuracy', 'mistake', 'blunder'])
export const RATING_SOURCE = 'game_record'

export const MAIA_BATCH_MAX = 64
export const MAIA_BATCH_MAX_BYTES = 32_768
export const MAIA_TIMEOUT_MS = 30_000
export const BEST_MOVE_TIMEOUT_MS = 20_000
export const UPSERT_CHUNK = 500

export const GOOD_MOVE_CP = 50
export const STILL_WINNING_CP = 500
export const GOOD_MOVE_LINES = 5

export const WEIGHTS_SHA: Readonly<Record<string, string>> = {
  'maia2-rapid': '65aae8465eed5e65df66a24ea7370715579f9e5435098d06fe18bdb1e267e997',
  'maia2-blitz': '5090d5d0d49dc29787c08d13febbed5b2da81a18c2ddcd8a90070cd3b43c44b2',
}

export function matchesWeightsPin(model: string, digest: unknown): digest is string {
  return typeof digest === 'string' && WEIGHTS_SHA[model] === digest
}

export const CHESS_COM_ELO_OFFSET = 0
export const LICHESS_ELO_OFFSET = 0
export type Platform = 'chess_com' | 'lichess' | 'upload'
export function toMaiaElo(rating: number, platform: Platform): number {
  return rating + (platform === 'chess_com' ? CHESS_COM_ELO_OFFSET : platform === 'lichess' ? LICHESS_ELO_OFFSET : 0)
}

export function maiaEloBand(elo: number): number | null {
  if (!Number.isFinite(elo)) return null
  if (elo < 1100) return 0
  if (elo >= 2000) return 10
  return Math.floor(elo / 100) - 10
}

export const HUMAN_SCORE_COLUMNS = [
  'move_id',
  'model',
  'weights_sha',
  'elo_used',
  'elo_band',
  'platform',
  'rating_source',
  'p_played',
  'top_uci',
  'p_top',
  'best_uci',
  'p_best',
  'engine_label',
  'depth',
] as const

export const GOOD_MOVE_COLUMNS = ['p_good', 'good_moves'] as const

export type HumanScoreRow = {
  move_id: string
  model: string
  weights_sha: string
  elo_used: number
  elo_band: number
  platform: Platform
  rating_source: string
  p_played: number
  top_uci: string
  p_top: number
  best_uci: string | null
  p_best: number | null
  engine_label: string | null
  depth: number | null
  p_good: number | null
  good_moves: number | null
}

export function scoreTableState(error: { code?: string | null } | null): 'present' | 'absent' | 'unknown' {
  if (!error) return 'present'
  return error.code === '42P01' || error.code === 'PGRST205' ? 'absent' : 'unknown'
}

export function humanScoringEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.MAIA_SCORING === 'on'
}

export function maiaUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  return loopbackOrigin(env.MAIA_URL)
}

export function loopbackOrigin(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.protocol !== 'http:') return null
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) return null
    if (u.pathname !== '/' || u.search || u.hash) return null
    return u.origin
  } catch {
    return null
  }
}

export interface ScoringGame {
  platform: string | null
  user_color: string | null
  user_rating_at_time: number | null
  opponent_rating_at_time: number | null
}

export interface ScoringMove {
  id: string
  ply_number: number
  san: string
  fen_before: string
  classification: string | null
}

export interface ScoreItem {
  moveId: string
  ply: number
  fen: string
  playedUci: string
  gated: boolean
}

export type SkipReason = 'under_ply_10' | 'unreadable_move' | 'no_rating' | 'not_scorable_game'

export interface Eligible {
  items: ScoreItem[]
  ratings: { self: number; oppo: number; platform: Platform } | null
  skipped: Partial<Record<SkipReason, number>>
}

const PLATFORMS: readonly string[] = ['chess_com', 'lichess', 'upload']
const positiveRating = (r: unknown): r is number => typeof r === 'number' && Number.isFinite(r) && r > 0 && r <= 4000

export function isUserPly(ply: number, userColor: 'white' | 'black'): boolean {
  return (ply % 2 === 1) === (userColor === 'white')
}

export function playedUci(fenBefore: string, san: string): string | null {
  try {
    const board = new Chess(fenBefore)
    const m = board.move(san)
    return `${m.from}${m.to}${m.promotion ?? ''}`
  } catch {
    return null
  }
}

export function eligibleItems(game: ScoringGame, moves: ScoringMove[]): Eligible {
  const skipped: Partial<Record<SkipReason, number>> = {}
  const bump = (r: SkipReason, n = 1) => {
    if (n > 0) skipped[r] = (skipped[r] ?? 0) + n
  }
  const colour = game.user_color === 'white' || game.user_color === 'black' ? game.user_color : null
  if (!colour || !game.platform || !PLATFORMS.includes(game.platform)) {
    bump('not_scorable_game', moves.length)
    return { items: [], ratings: null, skipped }
  }
  const own = moves.filter(m => Number.isInteger(m.ply_number) && isUserPly(m.ply_number, colour))
  if (!positiveRating(game.user_rating_at_time) || !positiveRating(game.opponent_rating_at_time)) {
    bump('no_rating', own.filter(m => m.ply_number >= MIN_SCORED_PLY).length)
    bump('under_ply_10', own.filter(m => m.ply_number < MIN_SCORED_PLY).length)
    return { items: [], ratings: null, skipped }
  }
  const platform = game.platform as Platform
  const items: ScoreItem[] = []
  for (const m of own) {
    if (m.ply_number < MIN_SCORED_PLY) {
      bump('under_ply_10')
      continue
    }
    const uci = playedUci(m.fen_before, m.san)
    if (!uci) {
      bump('unreadable_move')
      continue
    }
    items.push({
      moveId: m.id,
      ply: m.ply_number,
      fen: m.fen_before,
      playedUci: uci,
      gated: m.classification !== null && GATED_CLASSIFICATIONS.has(m.classification),
    })
  }
  return {
    items,
    ratings: {
      self: toMaiaElo(game.user_rating_at_time, platform),
      oppo: toMaiaElo(game.opponent_rating_at_time, platform),
      platform,
    },
    skipped,
  }
}

export interface MaiaPosition {
  fen: string
  elo_self: number
  elo_oppo: number
}

export type MaiaItemResult = { moves: Array<{ uci: string; p: number }> } | { error: string }
export interface MaiaBatchAnswer {
  model: string
  weights_sha: string
  results: MaiaItemResult[]
}

export function chunkPositions<T extends MaiaPosition>(positions: T[]): T[][] {
  const out: T[][] = []
  let cur: T[] = []
  const size = (xs: T[]) => Buffer.byteLength(JSON.stringify({ positions: xs.map(p => ({ fen: p.fen, elo_self: p.elo_self, elo_oppo: p.elo_oppo })) }))
  for (const p of positions) {
    const next = [...cur, p]
    if (cur.length && (next.length > MAIA_BATCH_MAX || size(next) > MAIA_BATCH_MAX_BYTES)) {
      out.push(cur)
      cur = [p]
    } else {
      cur = next
    }
  }
  if (cur.length) out.push(cur)
  return out
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const isProb = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1

export function parseBatchAnswer(body: unknown, expected: number): MaiaBatchAnswer | null {
  if (!body || typeof body !== 'object') return null
  const b = body as { model?: unknown; weights_sha?: unknown; results?: unknown }
  if (typeof b.model !== 'string' || !Array.isArray(b.results) || b.results.length !== expected) return null
  if (!matchesWeightsPin(b.model, b.weights_sha)) return null
  const results: MaiaItemResult[] = []
  for (const r of b.results) {
    if (!r || typeof r !== 'object') return null
    const item = r as { moves?: unknown; error?: unknown }
    if (typeof item.error === 'string' && item.moves === undefined) {
      results.push({ error: item.error })
      continue
    }
    if (!Array.isArray(item.moves) || item.moves.length === 0) return null
    const moves: Array<{ uci: string; p: number }> = []
    for (const m of item.moves) {
      const uci = (m as { uci?: unknown })?.uci
      const p = (m as { p?: unknown })?.p
      if (typeof uci !== 'string' || !UCI.test(uci) || !isProb(p)) return null
      moves.push({ uci, p })
    }
    results.push({ moves })
  }
  return { model: b.model, weights_sha: b.weights_sha, results }
}

export async function fetchMaiaBatch(url: string, positions: MaiaPosition[], token?: string): Promise<MaiaBatchAnswer | null> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  const res = await fetch(`${url}/v1/policy/batch`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ positions: positions.map(p => ({ fen: p.fen, elo_self: p.elo_self, elo_oppo: p.elo_oppo })) }),
    redirect: 'error',
    signal: AbortSignal.timeout(MAIA_TIMEOUT_MS),
  })
  if (!res.ok) return null
  return parseBatchAnswer(await res.json(), positions.length)
}

export interface BestMove {
  uci: string
  depth: number
  engineLabel: string
}

export function parseBestMove(data: unknown, label: string): BestMove | null {
  const d = data as { move?: unknown; depth?: unknown } | null
  const uci = d?.move
  const depth = d?.depth
  if (typeof uci !== 'string' || !UCI.test(uci)) return null
  if (typeof depth !== 'number' || !Number.isInteger(depth) || depth < DEFAULT_DEPTH) return null
  if (!label.trim()) return null
  return { uci, depth, engineLabel: label }
}

export async function bestMoveFromShim(fen: string): Promise<BestMove | null> {
  if (!topLinesSupported()) return null
  const url = loopbackOrigin(process.env.STOCKFISH_URL)
  if (!url) return null
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, depth: DEFAULT_DEPTH }),
      redirect: 'error',
      signal: AbortSignal.timeout(BEST_MOVE_TIMEOUT_MS),
    })
    if (!res.ok) return null
    return parseBestMove(await res.json(), engineLabel())
  } catch {
    return null
  }
}

export function goodMovesFromLines(data: unknown, whiteToMove: boolean): string[] | null {
  const lines = (data as { lines?: unknown } | null)?.lines
  if (!Array.isArray(lines) || lines.length === 0) return null
  const sign = whiteToMove ? 1 : -1
  const read: Array<{ uci: string; cp: number; mates: boolean }> = []
  for (const line of lines) {
    const l = line as { move?: unknown; centipawns?: unknown; depth?: unknown; type?: unknown }
    const cp = typeof l?.centipawns === 'string' || typeof l?.centipawns === 'number' ? Number(l.centipawns) : Number.NaN
    if (typeof l?.move !== 'string' || !UCI.test(l.move) || !Number.isFinite(cp)) return null
    if (typeof l.depth !== 'number' || l.depth < DEFAULT_DEPTH) return null
    read.push({ uci: l.move, cp: cp * sign, mates: l.type === 'mate' && cp * sign > 0 })
  }
  const best = read.reduce((a, b) => (b.cp > a.cp ? b : a))
  const good = read.filter(l => best.cp - l.cp <= GOOD_MOVE_CP || (best.mates && l.cp >= STILL_WINNING_CP))
  return good.length >= GOOD_MOVE_LINES ? null : good.map(l => l.uci)
}

export async function goodMovesFromShim(fen: string): Promise<string[] | null> {
  if (!topLinesSupported()) return null
  const url = loopbackOrigin(process.env.STOCKFISH_URL)
  if (!url) return null
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, depth: DEFAULT_DEPTH, multiPv: GOOD_MOVE_LINES }),
      redirect: 'error',
      signal: AbortSignal.timeout(BEST_MOVE_TIMEOUT_MS),
    })
    if (!res.ok) return null
    return goodMovesFromLines(await res.json(), fen.split(' ')[1] !== 'b')
  } catch {
    return null
  }
}

export type RowSkip = 'maia_item_error' | 'played_not_in_policy' | 'unknown_weights' | 'bad_rating'

export function buildRow(
  item: ScoreItem,
  result: MaiaItemResult,
  identity: Pick<MaiaBatchAnswer, 'model' | 'weights_sha'>,
  ratings: { self: number; platform: Platform },
  best: BestMove | null,
  good: readonly string[] | null = null
): { row: HumanScoreRow } | { skip: RowSkip } {
  if ('error' in result) return { skip: 'maia_item_error' }
  const { model, weights_sha } = identity
  if (!matchesWeightsPin(model, weights_sha)) return { skip: 'unknown_weights' }
  const eloUsed = ratings.self
  const band = maiaEloBand(eloUsed)
  if (!Number.isInteger(eloUsed) || eloUsed < 0 || eloUsed > 4000 || band === null) return { skip: 'bad_rating' }
  const played = result.moves.find(m => m.uci === item.playedUci)
  if (!played) return { skip: 'played_not_in_policy' }
  let top = result.moves[0]
  for (const m of result.moves) if (m.p > top.p) top = m
  const bestP = best ? result.moves.find(m => m.uci === best.uci) : undefined
  const withBest = item.gated && best !== null && bestP !== undefined
  const goodPs = withBest && good?.includes(best!.uci) ? good.map(uci => result.moves.find(m => m.uci === uci)?.p) : null
  const goodKnown = goodPs !== null && goodPs.every((p): p is number => p !== undefined)
  const pGood = goodKnown ? Math.min(1, Math.max(bestP!.p, goodPs.reduce((a, b) => a + b, 0))) : null
  return {
    row: {
      move_id: item.moveId,
      model,
      weights_sha,
      elo_used: eloUsed,
      elo_band: band,
      platform: ratings.platform,
      rating_source: RATING_SOURCE,
      p_played: played.p,
      top_uci: top.uci,
      p_top: top.p,
      best_uci: withBest ? best!.uci : null,
      p_best: withBest ? bestP!.p : null,
      engine_label: withBest ? best!.engineLabel : null,
      depth: withBest ? best!.depth : null,
      p_good: pGood,
      good_moves: goodKnown ? goodPs.length : null,
    },
  }
}

export interface ScoreDeps {
  maia: (positions: MaiaPosition[]) => Promise<MaiaBatchAnswer | null>
  bestMove: (fen: string) => Promise<BestMove | null>
  goodMoves: (fen: string) => Promise<string[] | null>
}

export interface ScoreSummary {
  rows: HumanScoreRow[]
  eligible: number
  gated: number
  withBest: number
  skipped: Partial<Record<SkipReason | RowSkip | 'maia_failed', number>>
  model: string | null
}

export async function scoreItems(eligible: Eligible, deps: ScoreDeps): Promise<ScoreSummary> {
  const summary: ScoreSummary = {
    rows: [],
    eligible: eligible.items.length,
    gated: eligible.items.filter(i => i.gated).length,
    withBest: 0,
    skipped: { ...eligible.skipped },
    model: null,
  }
  const bump = (r: keyof ScoreSummary['skipped'], n = 1) => {
    summary.skipped[r] = (summary.skipped[r] ?? 0) + n
  }
  const ratings = eligible.ratings
  if (!ratings || eligible.items.length === 0) return summary

  const best = new Map<string, BestMove | null>()
  const good = new Map<string, string[] | null>()
  for (const item of eligible.items) {
    if (!item.gated) continue
    try {
      best.set(item.moveId, await deps.bestMove(item.fen))
    } catch {
      best.set(item.moveId, null)
    }
    if (!best.get(item.moveId)) continue
    try {
      good.set(item.moveId, await deps.goodMoves(item.fen))
    } catch {
      good.set(item.moveId, null)
    }
  }

  const positions = eligible.items.map(item => ({ item, fen: item.fen, elo_self: ratings.self, elo_oppo: ratings.oppo }))
  for (const chunk of chunkPositions(positions)) {
    let answer: MaiaBatchAnswer | null = null
    try {
      answer = await deps.maia(chunk)
    } catch {
      answer = null
    }
    if (!answer) {
      bump('maia_failed', chunk.length)
      continue
    }
    summary.model = answer.model
    chunk.forEach((p, i) => {
      const built = buildRow(p.item, answer!.results[i], answer!, ratings, best.get(p.item.moveId) ?? null, good.get(p.item.moveId) ?? null)
      if ('skip' in built) bump(built.skip)
      else {
        summary.rows.push(built.row)
        if (built.row.best_uci !== null) summary.withBest++
      }
    })
  }
  return summary
}

export async function scoreGameMoves(
  supabase: SupabaseClient,
  gameId: string,
  deps: ScoreDeps,
  log: (line: string) => void = l => console.log(l)
): Promise<ScoreSummary | null> {
  try {
    const { data: game, error: gameError } = await supabase
      .from('games')
      .select('platform, user_color, user_rating_at_time, opponent_rating_at_time')
      .eq('id', gameId)
      .single()
    if (gameError || !game) {
      log(`[maia] ${gameId}: game read failed, no scores`)
      return null
    }
    const moves: ScoringMove[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from('moves')
        .select('id, ply_number, san, fen_before, classification')
        .eq('game_id', gameId)
        .order('ply_number')
        .range(from, from + 999)
      if (error || !data) {
        log(`[maia] ${gameId}: moves read failed, no scores`)
        return null
      }
      moves.push(...(data as ScoringMove[]))
      if (data.length < 1000) break
    }
    const summary = await scoreItems(eligibleItems(game as ScoringGame, moves), deps)
    for (let i = 0; i < summary.rows.length; i += UPSERT_CHUNK) {
      const { error } = await supabase
        .from('move_human_scores')
        .upsert(summary.rows.slice(i, i + UPSERT_CHUNK), { onConflict: 'move_id,model' })
      if (error) {
        log(`[maia] ${gameId}: upsert failed (${error.message.slice(0, 120)}), ${summary.rows.length - i} rows not stored`)
        return null
      }
    }
    log(`[maia] ${gameId}: ${summary.rows.length} of ${summary.eligible} scored, ${summary.withBest} with a best move; skipped ${JSON.stringify(summary.skipped)}`)
    return summary
  } catch (err) {
    log(`[maia] ${gameId}: scoring failed (${err instanceof Error ? err.message.slice(0, 120) : 'unknown'}), no scores`)
    return null
  }
}

export async function scoreAfterSave(
  supabase: SupabaseClient,
  gameId: string,
  env: NodeJS.ProcessEnv = process.env,
  log: (line: string) => void = l => console.log(l)
): Promise<ScoreSummary | null> {
  if (!humanScoringEnabled(env)) return null
  const url = maiaUrl(env)
  if (!url) {
    log(`[maia] ${gameId}: MAIA_SCORING=on but MAIA_URL is not a loopback http address; no scores`)
    return null
  }
  const token = env.MAIA_TOKEN?.trim() || undefined
  return scoreGameMoves(supabase, gameId, {
    maia: positions => fetchMaiaBatch(url, positions, token),
    bestMove: bestMoveFromShim,
    goodMoves: goodMovesFromShim,
  }, log)
}
