import type { Square } from 'chess.js'
import { exchangeCapture, losablePieces, staticExchange, wonBy } from './board-habits'
import { threatenedBy } from './check'
import type { CourseInstance } from './course'
import { landingCheck, NAMES, play } from './landing-square'
import type { SeenBoard } from './steps'

export interface Threat {
  from: string
  to: string
  san: string
  takes: string
  sentence: string
}

export interface PathBoard extends SeenBoard {
  after: string
  threat: Threat | null
}

export function threatAfter(x: Pick<CourseInstance, 'key' | 'fenBefore' | 'san' | 'reply'> & { lastMove: { fen: string } | null }): Threat | null {
  if (x.key === 'moved') {
    const check = landingCheck(x.fenBefore, x.san)
    if (check?.landing !== 'loose' || !check.capture) return null
    return { from: check.capture.from, to: check.capture.to, san: check.capture.san, takes: check.move.piece, sentence: check.sentence }
  }
  const played = play(x.fenBefore, x.san)
  if (!played) return null
  if (x.key === 'mate') {
    const reply = x.reply ? play(played.after, x.reply) : null
    if (!reply) return null
    return { from: reply.from, to: reply.to, san: reply.san, takes: 'mate', sentence: reply.san.endsWith('#') ? `They can mate you with ${reply.san}.` : `They can force mate, starting with ${reply.san}.` }
  }
  if (!x.lastMove) return null
  const inDanger = Array.from(threatenedBy(x.fenBefore, x.lastMove.fen)).map(sq => (sq === played.from ? (played.to as Square) : sq))
  const left = inDanger
    .filter(sq => losablePieces(played.after).has(sq))
    .map(sq => ({ sq, gain: staticExchange(played.after, sq) - wonBy(played) }))
    .filter(s => s.gain >= 2)
    .sort((a, b) => b.gain - a.gain || a.sq.localeCompare(b.sq))[0]
  const capture = left ? exchangeCapture(played.after, left.sq) : null
  if (!capture) return null
  const piece = NAMES[capture.captured!]
  return { from: capture.from, to: capture.to, san: capture.san, takes: piece, sentence: `They can take your ${piece} on ${left.sq} with ${capture.san}.` }
}

export function pathBoard(x: CourseInstance, seen: SeenBoard): PathBoard | null {
  const threat = threatAfter(x)
  if (!threat && play(x.fenBefore, x.san)) return null
  return { ...seen, after: x.fenAfter, threat }
}
