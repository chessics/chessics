import { Chess } from 'chess.js'
import { forcedMate } from './legal-moves'

const memo = new Map<string, string | null>()
const MEMO_MAX = 20_000

export function mateThreat(fen: string): string | null {
  const known = memo.get(fen)
  if (known !== undefined) return known
  let threat: string | null
  try {
    threat = forcedMate(new Chess(fen))
  } catch {
    threat = null
  }
  if (memo.size >= MEMO_MAX) memo.clear()
  memo.set(fen, threat)
  return threat
}
