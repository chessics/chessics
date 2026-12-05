import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CounterfactualRecord } from './counterfactual'

export function counterfactualKey(fen: string, heldUci: string, rootSan: string): string {
  return createHash('sha256').update(`${fen}|${heldUci}|${rootSan}`).digest('hex').slice(0, 24)
}

export const COUNTERFACTUAL_FIXTURE_PATH = join('worker', 'golden-dataset', 'counterfactual.json')

const g = globalThis as unknown as { __chessicsCounterfactual?: Map<string, CounterfactualRecord> }

export function counterfactualFixtures(root: string = process.cwd()): Map<string, CounterfactualRecord> {
  if (!g.__chessicsCounterfactual) {
    const path = join(root, COUNTERFACTUAL_FIXTURE_PATH)
    const records: CounterfactualRecord[] = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).records ?? [] : []
    g.__chessicsCounterfactual = new Map(records.map(r => [r.key, r]))
  }
  return g.__chessicsCounterfactual
}

export function fixtureCounterfactual(position: { fen: string; best_move: string | null; root_move_san: string }): CounterfactualRecord | null {
  if (!position.best_move) return null
  return counterfactualFixtures().get(counterfactualKey(position.fen, position.best_move, position.root_move_san)) ?? null
}
