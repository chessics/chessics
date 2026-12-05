import { Chess } from 'chess.js'
import { visibilityBand, SOMETIMES_FOUND_MIN, USUALLY_FOUND_MIN, CHESS_COM_ELO_OFFSET, LICHESS_ELO_OFFSET, type HumanScore, type VisibilityBand } from '@/lib/maia/scores'
import { rowToHumanScore, HUMAN_SCORE_SELECT } from '@/lib/maia/score-row'
import { ownedPositions } from '@/lib/training/positions-db'
import { judgeMove } from './judgement'
import type { MoveClassification, Platform } from '@/lib/supabase/types'

export const MIN_CLAIM_PLY = 10
export const CLAIM_MODEL = 'maia2-rapid'
export const CUT_POINT_N = 11_528

export interface VisibilityMove {
  id: string
  ply_number: number
  san: string
  fen_before: string
  eval_before: number | null
  eval_after: number | null
  classification: MoveClassification | null
}

export interface VisibilityReceipt {
  model: string
  weightsSha: string
  eloUsed: number
  eloBand: number
  bandRange: string
  ratingSource: string
  conversion: string
  pBest: number
  pPlayed: number
  topUci: string
  topSan: string | null
  pTop: number
  bestUci: string
  engineLabel: string
  depth: number
  cutPoints: string
}

export interface VisibilityClaim {
  ply: number
  moveNumber: number
  playedSan: string
  bestSan: string
  band: VisibilityBand
  target: boolean
  sentence: string
  receipt: VisibilityReceipt
}

const CLAIM_FAULTS: ReadonlySet<MoveClassification> = new Set<MoveClassification>(['mistake', 'blunder'])

export function bandSentence(band: VisibilityBand, bestSan: string): string {
  if (band === 'usually_found') return `Most players at this rating would find ${bestSan} here.`
  if (band === 'sometimes_found') return `Some players at this rating would find ${bestSan} here, and some would miss it.`
  return `Most players at this rating would miss ${bestSan} here.`
}

export function bandRange(band: number): string {
  if (band <= 0) return 'below 1100'
  if (band >= 10) return '2000 and above'
  const lo = 1000 + band * 100
  return `${lo}–${lo + 99}`
}

function conversion(platform: Platform): string {
  if (platform === 'chess_com') return `chess.com rating used as is (offset ${CHESS_COM_ELO_OFFSET}; W1, 24 Nov)`
  if (platform === 'lichess') return `lichess rating used as is (offset ${LICHESS_ELO_OFFSET})`
  return 'rating used as is'
}

function sanOf(fen: string, uci: string): string | null {
  try {
    const board = new Chess(fen)
    const m = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined })
    return m.san
  } catch {
    return null
  }
}

function uciOf(fen: string, san: string): string | null {
  try {
    const m = new Chess(fen).move(san)
    return `${m.from}${m.to}${m.promotion ?? ''}`
  } catch {
    return null
  }
}

export function isUserPly(ply: number, userColor: 'white' | 'black'): boolean {
  return (ply % 2 === 1) === (userColor === 'white')
}

export function candidatePlies(moves: readonly VisibilityMove[], userColor: 'white' | 'black' | null): VisibilityMove[] {
  if (userColor !== 'white' && userColor !== 'black') return []
  return moves.filter(m =>
    Number.isInteger(m.ply_number) && m.ply_number >= MIN_CLAIM_PLY && isUserPly(m.ply_number, userColor)
    && CLAIM_FAULTS.has(judgeMove(m) as MoveClassification))
}

const ORDER: Record<VisibilityBand, number> = { usually_found: 0, sometimes_found: 1, rarely_found: 2 }

export function visibilityClaims(
  moves: readonly VisibilityMove[],
  scores: readonly HumanScore[],
  ctx: { userColor: 'white' | 'black' | null; withheldPlies: ReadonlySet<number> },
): VisibilityClaim[] {
  const byMove = new Map<string, HumanScore>()
  for (const s of scores) if (s.model === CLAIM_MODEL) byMove.set(s.moveId, s)
  const claims: VisibilityClaim[] = []
  for (const m of candidatePlies(moves, ctx.userColor)) {
    if (ctx.withheldPlies.has(m.ply_number)) continue
    const s = byMove.get(m.id)
    if (!s || s.pBest === null || s.bestUci === null) continue
    const band = visibilityBand(s.pBest)
    if (!band) continue
    const played = uciOf(m.fen_before, m.san)
    if (!played || played === s.bestUci) continue
    const bestSan = sanOf(m.fen_before, s.bestUci)
    if (!bestSan) continue
    claims.push({
      ply: m.ply_number,
      moveNumber: Math.ceil(m.ply_number / 2),
      playedSan: m.san,
      bestSan,
      band,
      target: band === 'usually_found',
      sentence: bandSentence(band, bestSan),
      receipt: {
        model: s.model,
        weightsSha: s.weightsSha,
        eloUsed: s.eloUsed,
        eloBand: s.eloBand,
        bandRange: bandRange(s.eloBand),
        ratingSource: s.ratingSource === 'game_record' ? 'the rating on the game record' : s.ratingSource,
        conversion: conversion(s.platform),
        pBest: s.pBest,
        pPlayed: s.pPlayed,
        topUci: s.topUci,
        topSan: sanOf(m.fen_before, s.topUci),
        pTop: s.pTop,
        bestUci: s.bestUci,
        engineLabel: s.engineLabel,
        depth: s.depth,
        cutPoints: `rarely below ${SOMETIMES_FOUND_MIN.toFixed(3)}, usually from ${USUALLY_FOUND_MIN.toFixed(3)} (calibrated on ${CUT_POINT_N.toLocaleString('en-US')} moves)`,
      },
    })
  }
  return claims.sort((a, b) => ORDER[a.band] - ORDER[b.band] || a.ply - b.ply)
}

export interface VisibilityDb {
  from(table: string): {
    select(columns: string): {
      in(column: string, values: readonly (string | number)[]): PromiseLike<{ data: unknown[] | null; error: unknown }> & {
        eq(column: string, value: string): PromiseLike<{ data: unknown[] | null; error: unknown }> & {
          in(column: string, values: readonly (string | number)[]): PromiseLike<{ data: unknown[] | null; error: unknown }>
        }
      }
      eq(column: string, value: string): {
        in(column: string, values: readonly (string | number)[]): PromiseLike<{ data: unknown[] | null; error: unknown }>
      }
    }
  }
}

export async function loadVisibilityClaims(
  db: VisibilityDb,
  input: { gameId: string; userId: string; userColor: 'white' | 'black' | null; moves: readonly VisibilityMove[] },
): Promise<VisibilityClaim[]> {
  const candidates = candidatePlies(input.moves, input.userColor)
  if (candidates.length === 0) return []
  const scoresRes = await db.from('move_human_scores').select(HUMAN_SCORE_SELECT).in('move_id', candidates.map(m => m.id)).eq('model', CLAIM_MODEL)
  if (scoresRes.error || !scoresRes.data) return []
  const scores = scoresRes.data.map(rowToHumanScore).filter((s): s is HumanScore => s !== null)
  if (scores.length === 0) return []

  const plies = candidates.map(m => m.ply_number)
  const all = new Set(plies)
  let positions: { data: Array<{ id: string; root_ply: number }> | null; error: unknown }
  try {
    positions = await ownedPositions<{ id: string; root_ply: number }>(input.userId, 'id, root_ply')
      .eq('game_id', input.gameId)
      .in('root_ply', plies)
  } catch {
    return []
  }
  if (positions.error || !positions.data) return visibilityClaims(input.moves, scores, { userColor: input.userColor, withheldPlies: all })
  const rows = positions.data
  const withheld = new Set<number>()
  if (rows.length > 0) {
    const answered = await db.from('interactions').select('position_id').eq('user_id', input.userId).in('position_id', rows.map(r => r.id))
    if (answered.error || !answered.data) return visibilityClaims(input.moves, scores, { userColor: input.userColor, withheldPlies: all })
    const done = new Set((answered.data as Array<{ position_id: string }>).map(r => r.position_id))
    for (const r of rows) if (!done.has(r.id)) withheld.add(r.root_ply)
  }
  return visibilityClaims(input.moves, scores, { userColor: input.userColor, withheldPlies: withheld })
}
