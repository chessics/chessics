import { Chess, type Square } from 'chess.js'
import { threatenedBy } from './check'
import type { ChapterKey } from './course'
import { NAMES, play } from './landing-square'

export function letThem(key: ChapterKey, fenBefore: string, san: string, reply: string | null): string | null {
  const after = reply && play(fenBefore, san)?.after
  if (!after) return null
  if (key === 'mate') return 'force mate'
  const took = play(after, reply)?.captured
  return took ? `take your ${NAMES[took]}` : null
}

export function letNow(key: ChapterKey, fenBefore: string, san: string, reply: string | null): { let: string | null; reply: string | null } {
  const says = letThem(key, fenBefore, san, reply)
  return { let: says, reply: says && reply }
}

const WORTH = 'pnbrq'

function endangered(fen: string, before: string): Square[] {
  try {
    const board = new Chess(fen)
    const worth = (sq: Square) => WORTH.indexOf(board.get(sq)?.type ?? '')
    return Array.from(threatenedBy(fen, before)).sort((a, b) => worth(b) - worth(a))
  } catch {
    return []
  }
}

export function attackedBy(key: ChapterKey, fen: string, last: { fen: string } | null): string | null {
  const [square] = key === 'lastmove' && last ? endangered(fen, last.fen) : []
  return square ? NAMES[new Chess(fen).get(square)!.type] : null
}

export function couldAlready(fen: string, last: { fen: string } | null, take: { from: string; to: string } | null): boolean {
  if (!last || !take || !endangered(fen, last.fen).includes(take.to as Square)) return false
  const f = fen.split(' ')
  return play([f[0], f[1] === 'w' ? 'b' : 'w', f[2], '-', ...f.slice(4)].join(' '), { from: take.from, to: take.to }) !== null
}
