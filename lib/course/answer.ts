import { Chess } from 'chess.js'
import { chapterOf, CHAPTERS, type ChapterKey, type CourseMove } from './course'
import { checkMove } from './check'
import { moveNumber } from './steps'
import type { Color } from '../supabase/types'

export interface CourseAnswer {
  chapter: ChapterKey
  rule: string
  yours: { from: string; to: string; san: string; repeats: boolean; sentence: string } | null
  game: { from: string; to: string; san: string; moveNumber: string; repeats: boolean; sentence: string }
}

export const COURSE_ANSWER_KEYS = ['chapter', 'rule', 'yours', 'game'] as const satisfies readonly (keyof CourseAnswer)[]

export type AnswerFailure = 'not_a_chapter_position' | 'illegal_move'

export function courseAnswer(row: CourseMove, previous: CourseMove | undefined, color: Color, move: string | null): CourseAnswer | AnswerFailure {
  const key = chapterOf(row, previous, color)
  if (!key) return 'not_a_chapter_position'
  const prevFenBefore = previous && previous.fen_after === row.fen_before ? previous.fen_before : null
  let yours: CourseAnswer['yours'] = null
  if (move !== null) {
    const uci = { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }
    const played = legal(row.fen_before, uci)
    if (!played) return 'illegal_move'
    const check = checkMove({ key, fenBefore: row.fen_before, prevFenBefore, move: { from: played.from, to: played.to, promotion: played.promotion } })!
    yours = { from: played.from, to: played.to, san: played.san, repeats: check.repeats, sentence: check.sentence }
  }
  const gameMove = new Chess(row.fen_before).move(row.san)
  const gameCheck = checkMove({ key, fenBefore: row.fen_before, prevFenBefore, move: row.san })!
  return {
    chapter: key,
    rule: CHAPTERS.find(c => c.key === key)!.rule,
    yours,
    game: {
      from: gameMove.from,
      to: gameMove.to,
      san: gameMove.san,
      moveNumber: moveNumber(row.ply_number),
      repeats: gameCheck.repeats,
      sentence: gameCheck.sentence,
    },
  }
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
