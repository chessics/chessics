import type { Color, MoveClassification } from '@/lib/supabase/types'
import { reviewChainVerdict } from '@/lib/review/chain-roots'
import { groupChains, type GroupableChain } from '@/lib/review/chain-groups'
import { moveNumberOfPly } from '@/lib/review/decided-at'
import { judgeMove, withJudgement } from '@/lib/review/judgement'
import type { KeyMomentMove } from '@/lib/review/key-moment'
import { missedChances } from '@/lib/review/missed-chances'
import type { Mark, MarkKind } from './types'

export interface MarkMove extends KeyMomentMove {
  classification: MoveClassification | null
}

const sided = (color: Color | null): color is Color => color === 'white' || color === 'black'

export function recorderMarks(moves: readonly MarkMove[], userColor: Color | null): Mark[] {
  if (!sided(userColor)) return []
  const parity = userColor === 'white' ? 1 : 0
  const chances = new Set(missedChances(moves, userColor).map(c => c.replyPly))
  const marks: Mark[] = []
  const seen = new Set<number>()
  for (const m of withJudgement(moves)) {
    if (seen.has(m.ply_number)) continue
    const own = m.ply_number % 2 === parity
    let kind: MarkKind | null = null
    if (own && chances.has(m.ply_number)) kind = 'missed_chance'
    else if (own && m.classification === 'blunder') kind = 'blunder'
    else if (own && m.classification === 'mistake') kind = 'mistake'
    else if (!own && m.classification === 'blunder') kind = 'opponent_blunder'
    if (!kind) continue
    seen.add(m.ply_number)
    marks.push({ ply: m.ply_number, kind, moveSan: m.san })
  }
  return marks.sort((a, b) => a.ply - b.ply)
}

export const isUserMark = (m: Mark) => m.kind !== 'opponent_blunder'

export const MARK_TOKEN: Record<MarkKind, string> = {
  blunder: '--blunder',
  mistake: '--blunder',
  missed_chance: '--text',
  opponent_blunder: '--text-muted',
}

export const MARK_KEY: readonly { kind: MarkKind; label: string }[] = [
  { kind: 'blunder', label: 'Blunder' },
  { kind: 'mistake', label: 'Mistake' },
  { kind: 'missed_chance', label: 'Missed chance' },
  { kind: 'opponent_blunder', label: 'Opponent’s blunder' },
]

export const BRACKET_KEY = 'A move that led to a later blunder or mistake'

export const MARKS_SOURCE =
  'Each of your moves judged by how much it changed your chance of winning, from the stored evaluations; a missed chance is a reply that left you worse again just after your opponent’s move had brought you back to about equal or better.'

export function markName(m: Mark): string {
  const n = moveNumberOfPly(m.ply)
  switch (m.kind) {
    case 'blunder':
      return `Move ${n}, ${m.moveSan}: blunder`
    case 'mistake':
      return `Move ${n}, ${m.moveSan}: mistake`
    case 'missed_chance':
      return `Move ${n}, ${m.moveSan}: missed chance`
    case 'opponent_blunder':
      return `Move ${n}, opponent's blunder ${m.moveSan}`
  }
}

export interface Bracket {
  rootPly: number
  rootSan: string
  blunderPly: number
  blunderSan: string
  sentence: string
}

export interface BracketChain extends GroupableChain {
  terminal_blunder_san: string
}

export function chainBrackets(
  chains: readonly BracketChain[],
  moves: readonly { ply_number: number; eval_before: number | null; eval_after: number | null; classification: MoveClassification | null }[],
  userColor: Color | null,
): Bracket[] {
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  const standAlone = new Set<string>()
  const rootBlunder = new Set<string>()
  const alreadyLost = new Set<string>()
  for (const c of chains) {
    const v = reviewChainVerdict(c, moves, userColor)
    if (v === 'stands_alone') standAlone.add(c.id)
    else if (v === 'root_blunder') rootBlunder.add(c.id)
    else if (v === 'already_lost') alreadyLost.add(c.id)
  }
  const out: Bracket[] = []
  for (const g of groupChains(chains, standAlone, { rootBlunder, alreadyLost })) {
    if (g.kind !== 'chain') continue
    const b = g.blunders[0]
    if (!b || b.ply <= g.root.ply) continue
    const row = byPly.get(b.ply)
    const judged = row ? judgeMove(row) : null
    const word = judged === 'blunder' || judged === 'mistake' ? `the ${judged} ` : ''
    const sentence = `${g.root.san} at move ${g.root.moveNumber} led to ${word}${b.san} at move ${b.moveNumber}.`
    out.push({ rootPly: g.root.ply, rootSan: g.root.san, blunderPly: b.ply, blunderSan: b.san, sentence })
  }
  return out
}

export function bracketName(b: Bracket): string {
  return `Slide: ${b.sentence}`
}

export const KEYBOARD_HINT = 'Arrow keys move between the marks, and Enter shows that move on the board.'

export type SeekKind = MarkKind | 'chain'

export type RecorderItem =
  | { type: 'mark'; ply: number; mark: Mark }
  | { type: 'bracket'; ply: number; bracket: Bracket }

export function recorderItems(marks: readonly Mark[], brackets: readonly Bracket[]): RecorderItem[] {
  const items: RecorderItem[] = [
    ...brackets.map(b => ({ type: 'bracket' as const, ply: b.rootPly, bracket: b })),
    ...marks.map(m => ({ type: 'mark' as const, ply: m.ply, mark: m })),
  ]
  return items.sort((a, b) => a.ply - b.ply || (a.type === b.type ? 0 : a.type === 'bracket' ? -1 : 1))
}

export function itemName(item: RecorderItem): string {
  return item.type === 'mark' ? markName(item.mark) : bracketName(item.bracket)
}

export function itemSeek(item: RecorderItem): { ply: number; kind: SeekKind } {
  return item.type === 'mark' ? { ply: item.mark.ply, kind: item.mark.kind } : { ply: item.bracket.rootPly, kind: 'chain' }
}

export type RecorderKeyAction = { move: number } | { seek: true } | null

export function recorderKey(key: string, index: number, count: number): RecorderKeyAction {
  if (count < 1) return null
  const last = count - 1
  const at = Math.max(0, Math.min(last, index))
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return { move: Math.min(last, at + 1) }
    case 'ArrowLeft':
    case 'ArrowUp':
      return { move: Math.max(0, at - 1) }
    case 'Home':
      return { move: 0 }
    case 'End':
      return { move: last }
    case 'Enter':
    case ' ':
    case 'Spacebar':
      return { seek: true }
    default:
      return null
  }
}

export function recorderTabStop(items: readonly RecorderItem[], stopPly: number | null): number {
  if (items.length === 0) return -1
  if (stopPly === null) return 0
  const i = items.findIndex(it => it.ply >= stopPly)
  return i === -1 ? 0 : i
}
