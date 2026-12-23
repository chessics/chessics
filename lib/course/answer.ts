import { Chess } from 'chess.js'
import { chapterOf, CHAPTERS, type ChapterKey, type CourseMove } from './course'
import { checkMove, type HabitCheck } from './check'
import { mateThreat } from './mate-threat'
import { threatAfter, type Threat } from './path-boards'
import { moveNumber } from './steps'
import type { Color } from '../supabase/types'

export interface CheckedMove {
  from: string
  to: string
  san: string
  repeats: boolean
  verdict: string
  sentence: string
  reply: { from: string; to: string; san: string } | null
}

export interface CourseAnswer {
  chapter: ChapterKey
  rule: string
  yours: CheckedMove | null
  game: CheckedMove & { moveNumber: string }
}

export const COURSE_ANSWER_KEYS = ['chapter', 'rule', 'yours', 'game'] as const satisfies readonly (keyof CourseAnswer)[]

export type AnswerFailure = 'not_a_chapter_position' | 'illegal_move'

export function courseAnswer(row: CourseMove, previous: CourseMove | undefined, color: Color, move: string | null): CourseAnswer | AnswerFailure {
  const key = chapterOf(row, previous, color)
  if (!key) return 'not_a_chapter_position'
  const prevFenBefore = previous && previous.fen_after === row.fen_before ? previous.fen_before : null
  const checked = (m: { from: string; to: string; san: string; promotion?: string }): CheckedMove => {
    const check = checkMove({ key, fenBefore: row.fen_before, prevFenBefore, move: { from: m.from, to: m.to, promotion: m.promotion } })!
    const after = new Chess(row.fen_before).move(m.san).after
    const threat = check.repeats
      ? threatAfter({ key, fenBefore: row.fen_before, san: m.san, lastMove: prevFenBefore ? { fen: prevFenBefore } : null, reply: key === 'mate' ? mateThreat(after) : null })
      : null
    return {
      from: m.from,
      to: m.to,
      san: m.san,
      repeats: check.repeats,
      verdict: verdict(key, check, threat),
      sentence: said(key, check, threat),
      reply: threat && { from: threat.from, to: threat.to, san: threat.san },
    }
  }
  let yours: CourseAnswer['yours'] = null
  if (move !== null) {
    const played = legal(row.fen_before, { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    if (!played) return 'illegal_move'
    yours = checked(played)
  }
  return {
    chapter: key,
    rule: CHAPTERS.find(c => c.key === key)!.rule,
    yours,
    game: { ...checked(new Chess(row.fen_before).move(row.san)), moveNumber: moveNumber(row.ply_number) },
  }
}

function said(key: ChapterKey, check: HabitCheck, threat: Threat | null): string {
  if (!threat || key === 'mate') return check.sentence
  return key === 'lastmove' ? `Their last move put it in danger, and they take it with ${threat.san}.` : threat.sentence
}

function verdict(key: ChapterKey, check: HabitCheck, threat: Threat | null): string {
  if (check.repeats) {
    if (key === 'mate') return check.sentence.includes('force mate') ? 'They can force mate' : 'They mate you'
    return threat ? `They take your ${threat.takes}` : 'They can take it'
  }
  if (check.sentence.endsWith('a pawn down.')) return 'A pawn down'
  if (key === 'mate') return 'No quick mate'
  if (key === 'moved') return /moves (a pawn|your king)/.test(check.sentence) ? 'No piece to take' : "They can't win it"
  return check.sentence.includes("isn't stored") ? 'Not checked' : 'Saved'
}

function legal(fen: string, m: { from: string; to: string; promotion?: string }) {
  for (const promotion of [m.promotion, 'q']) {
    try {
      const played = new Chess(fen).move({ from: m.from, to: m.to, promotion })
      if (played) return { from: played.from, to: played.to, promotion: played.promotion, san: played.san }
    } catch {
    }
  }
  return null
}
