import { Chess } from 'chess.js'
import { maiaEloBand } from '@/lib/maia/score-row'
import { standing } from './reveal'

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
  ratings: { white: number; black: number; platform: string; source: string; maia_white: number; maia_black: number; conversion: string }
  model: string
  weights_sha: string
  seed: string
  n: number
  horizon: number
  temperature: number
  end_engine: string
  branches: { held: Rollout[]; played: Rollout[] }
}

export const MIN_ROLLOUT_PLY = 10
export const MOST_SHARE = 2 / 3

export type Outcome = 'better' | 'level' | 'worse'

export function outcomeOf(cpUser: number): Outcome {
  if (cpUser >= 50) return 'better'
  if (cpUser > -50) return 'level'
  return 'worse'
}

export function userCp(r: Rollout, userColor: 'white' | 'black'): number {
  return userColor === 'white' ? r.end_cp_white : -r.end_cp_white
}

export type Counts = Record<Outcome, number>

export function countOutcomes(rollouts: Rollout[], userColor: 'white' | 'black'): Counts {
  const c: Counts = { better: 0, level: 0, worse: 0 }
  for (const r of rollouts) c[outcomeOf(userCp(r, userColor))]++
  return c
}

export function medianRollout(rollouts: Rollout[], userColor: 'white' | 'black'): Rollout | null {
  if (rollouts.length === 0) return null
  const sorted = [...rollouts].sort((a, b) => userCp(a, userColor) - userCp(b, userColor) || a.index - b.index)
  return sorted[Math.floor((sorted.length - 1) / 2)]
}

const ENDED: Record<Outcome, string> = {
  better: 'better for your side',
  level: 'about level',
  worse: 'worse for your side',
}

export function outcomeSentence(moveSan: string, counts: Counts): string | null {
  const n = counts.better + counts.level + counts.worse
  if (n === 0) return null
  const lead = (['better', 'level', 'worse'] as const).find(o => counts[o] / n >= MOST_SHARE)
  const opener = `After ${moveSan}, `
  if (lead) {
    const q = counts[lead] === n ? 'all' : 'most'
    return `${opener}${q} of these play-outs between players at this rating ended ${ENDED[lead]}.`
  }
  const seen = (['better', 'level', 'worse'] as const).filter(o => counts[o] > 0)
  const parts = seen.map((o, i) => (i === 0 ? `some ended ${ENDED[o]}` : `some ${o === 'level' ? 'about level' : o === 'better' ? 'better' : 'worse'}`))
  const list = parts.length === 2 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  return `${opener}these play-outs between players at this rating went different ways: ${list}.`
}

function sanLine(fen: string, ucis: string[]): string[] | null {
  const c = new Chess(fen)
  const out: string[] = []
  for (const u of ucis) {
    try {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
      if (!m) return null
      out.push(m.san)
    } catch {
      return null
    }
  }
  return out
}

export interface BranchView {
  san: string
  counts: Counts
  sentence: string
  median_cp: number
  median_standing: string
  ends: Partial<Record<RolloutEnd, number>>
}

export interface CounterfactualReveal {
  fen: string
  line_uci: string[]
  line_san: string[]
  sentence: string
  line_note: string
  behind: { held: BranchView; played: BranchView }
  receipt: {
    model: string
    weights_sha: string
    rating_white: number
    rating_black: number
    maia_white: number
    maia_black: number
    band_white: number | null
    band_black: number | null
    rating_source: string
    conversion: string
    n: number
    horizon: number
    temperature: number
    seed: string
    paired: true
    end_engine: string
    representative_index: number
  }
}

function branchView(rec: CounterfactualRecord, which: 'held' | 'played'): BranchView | null {
  const rollouts = rec.branches[which]
  const uci = which === 'held' ? rec.held_uci : rec.played_uci
  const san = sanLine(rec.fen, [uci])?.[0]
  const median = medianRollout(rollouts, rec.user_color)
  if (!san || !median) return null
  const counts = countOutcomes(rollouts, rec.user_color)
  const sentence = outcomeSentence(san, counts)
  if (!sentence) return null
  const ends: Partial<Record<RolloutEnd, number>> = {}
  for (const r of rollouts) ends[r.end] = (ends[r.end] ?? 0) + 1
  const m = userCp(median, rec.user_color)
  return { san, counts, sentence, median_cp: m, median_standing: standing(m), ends }
}

export function counterfactualReveal(rec: CounterfactualRecord, revealedBestUci: string | null): CounterfactualReveal | null {
  if (rec.root_ply < MIN_ROLLOUT_PLY) return null
  if (!revealedBestUci || revealedBestUci !== rec.held_uci) return null
  if (rec.branches.held.length !== rec.n || rec.branches.played.length !== rec.n || rec.n === 0) return null
  const held = branchView(rec, 'held')
  const played = branchView(rec, 'played')
  const median = medianRollout(rec.branches.held, rec.user_color)
  if (!held || !played || !median) return null
  const line_uci = [rec.held_uci, ...median.moves]
  const line_san = sanLine(rec.fen, line_uci)
  if (!line_san) return null
  return {
    fen: rec.fen,
    line_uci,
    line_san,
    sentence: held.median_cp < played.median_cp
      ? `In these play-outs, the middle outcome after ${held.san} scored lower for your side than after ${played.san}.`
      : held.sentence,
    line_note: 'The middle outcome of these play-outs',
    behind: { held, played },
    receipt: {
      model: rec.model,
      weights_sha: rec.weights_sha,
      rating_white: rec.ratings.white,
      rating_black: rec.ratings.black,
      maia_white: rec.ratings.maia_white,
      maia_black: rec.ratings.maia_black,
      band_white: maiaEloBand(rec.ratings.maia_white),
      band_black: maiaEloBand(rec.ratings.maia_black),
      rating_source: rec.ratings.source,
      conversion: rec.ratings.conversion,
      n: rec.n,
      horizon: rec.horizon,
      temperature: rec.temperature,
      seed: rec.seed,
      paired: true,
      end_engine: rec.end_engine,
      representative_index: median.index,
    },
  }
}
