import type { Game } from '@/lib/supabase/types'
import { one, type OneOrMany } from '@/lib/supabase/embed'
import { evalCp } from '@/lib/eval-cp'

export interface GameAccuracy {
  evaluated: boolean
  analyzedAt?: string | null
  overall_accuracy: number | null
}

export type GameWithAccuracy = Game & GameAccuracy

export interface AccuracyEmbed {
  moves: { ply_number: number }[]
  game_analyses?: OneOrMany<{ id?: string; created_at?: string; overall_accuracy: number | string | null }>
}
export type GameWithEmbeddedAnalysis = Game & AccuracyEmbed

export function gameAccuracy(evaluated: boolean, raw: unknown): GameAccuracy {
  return { evaluated, overall_accuracy: evaluated ? evalCp(raw) : null }
}

export function withAccuracy<T extends AccuracyEmbed>({ moves, game_analyses, ...game }: T) {
  const analysis = one(game_analyses)
  return { ...game, ...gameAccuracy(moves.length > 0, analysis?.overall_accuracy), analyzedAt: analysis?.created_at }
}

export function batchAccuracy(stored: number | null, games: readonly (GameAccuracy | undefined)[],
  generatedAt?: string): number | null {
  if (!games.length || games.some(g => !g)) return null
  const batchTime = generatedAt ? Date.parse(generatedAt) : NaN
  const replaced = games.some(g => g?.analyzedAt && Date.parse(g.analyzedAt) > batchTime)
  if (!replaced && (stored == null || games.every(g => g!.evaluated))) return stored ?? null
  const values = games.flatMap(g => g?.overall_accuracy == null ? [] : [g.overall_accuracy])
  return values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length) : null
}

export function accuracyForReport(report: { generated_at: string; game_ids: string[] | null; overall_accuracy: number | null },
  scores: ReadonlyMap<string, GameAccuracy>): number | null {
  const ids = Array.from(new Set(report.game_ids))
  return batchAccuracy(report.overall_accuracy, ids.map(id => scores.get(id)), report.generated_at)
}
