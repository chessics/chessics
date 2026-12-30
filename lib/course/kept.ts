import type { Color } from '../supabase/types'
import type { ChapterKey, CourseInstance } from './course'
import { play } from './landing-square'
import { attackedBy, letNow } from './lets'
import { threatAfter } from './path-boards'
import { moveNumber } from './steps'

interface Drawn {
  from: string
  to: string
  san: string
}

export interface Let {
  let: string | null
  reply: string | null
}

export interface KeptBoard {
  fen: string
  color: Color
  moveNumber: string
  yours: Drawn
  game: (Drawn & Let) | null
  last: (Drawn & { fen: string }) | null
  attacked: string | null
}

export function lastNow(key: ChapterKey, fen: string, last: KeptBoard['last']): Pick<KeptBoard, 'last' | 'attacked'> {
  return { last: key === 'lastmove' && last ? { fen: last.fen, ...drawn(last) } : null, attacked: attackedBy(key, fen, last) }
}

export interface Kept {
  practice: KeptBoard[]
  check: KeptBoard[]
}

const drawn = (m: Drawn): Drawn => ({ from: m.from, to: m.to, san: m.san })

export function keptBoard(x: Pick<CourseInstance, 'key' | 'fenBefore' | 'color' | 'ply' | 'from' | 'to' | 'san' | 'reply' | 'lastMove'>, uci: string | null, slip: boolean): KeptBoard | null {
  const yours = uci && play(x.fenBefore, { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return yours ? { fen: x.fenBefore, color: x.color, moveNumber: moveNumber(x.ply), yours: drawn(yours), game: slip ? { ...drawn(x), ...letNow(x.key, x.fenBefore, x.san, threatAfter(x)?.san ?? null) } : null, ...lastNow(x.key, x.fenBefore, x.lastMove) } : null
}
