import { Chess, type Square } from 'chess.js'
import type { CourseMove } from '../course/course'
import type { InstanceFacts } from '../diagnosis/finding'
import { reasonFor, type Line, type Reason } from './reason'
import type { Reasons } from './reason-words'

export interface LinesRow { gameId: string; ply: number; lines: unknown }

const lineOf = (raw: unknown): Line | null => {
  const l = raw as { moves?: unknown; cp?: unknown } | null | undefined
  return l && Array.isArray(l.moves) && l.moves.every((m) => typeof m === 'string') && typeof l.cp === 'number' && Number.isFinite(l.cp)
    ? { moves: l.moves, cp: l.cp }
    : null
}

export function parseLines(raw: unknown): { reply: Line; best: Line[]; pass: Line | null } | null {
  const l = raw as { reply?: unknown; best?: unknown; pass?: unknown } | null | undefined
  const reply = lineOf(l?.reply)
  const best = Array.isArray(l?.best) ? l.best.map(lineOf) : []
  if (!reply || best.length === 0 || best.some((b) => !b) || (l!.pass !== null && !lineOf(l!.pass))) return null
  return { reply, best: best as Line[], pass: lineOf(l!.pass) }
}

function landedOn(moves: readonly CourseMove[] | null): (gameId: string, ply: number) => Square | null {
  const rows = new Map((moves ?? []).map((m) => [`${m.game_id}:${m.ply_number}`, m]))
  return (gameId, ply) => {
    const row = rows.get(`${gameId}:${ply}`)
    try { return row ? new Chess(row.fen_before).move(row.san).to : null } catch { return null }
  }
}

export function reasonsFrom(rows: readonly LinesRow[], sudden: readonly InstanceFacts[], moves: readonly CourseMove[] | null): Reasons | undefined {
  const at = new Map(rows.map((r) => [`${r.gameId}:${r.ply}`, r.lines]))
  const landed = landedOn(moves)
  const out = new Map<string, Reason>()
  for (const i of sudden) {
    const key = `${i.gameId}:${i.rootPly}`
    const lines = parseLines(at.get(key))
    if (lines) out.set(key, reasonFor({ fenBefore: i.fenBefore, san: i.rootSan, ...lines, lastTo: landed(i.gameId, i.rootPly - 1) }))
  }
  return out.size > 0 ? out : undefined
}

const ABOUT_A_BETTER_MOVE: ReadonlySet<Reason['kind']> = new Set<Reason['kind']>(['free', 'winmissed', 'attack', 'matemissed', 'only', 'none'])

export const publicReason = (r: Reason): Reason =>
  ABOUT_A_BETTER_MOVE.has(r.kind) ? { ...r, piece: null, square: null, reply: null, taker: null, by: null, with: null } : r
