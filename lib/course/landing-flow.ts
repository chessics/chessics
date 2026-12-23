import { Chess, type Square } from 'chess.js'
import type { LandingView } from './landing-lesson'

export interface Frame {
  fen: string
  lastMove: { from: string; to: string } | null
}

export interface Mark {
  orig: string
  dest?: string
  brush: string
}

export type Help = 'stop' | 'warn' | 'none'

export const HELP_LABEL: Record<Help, string> = {
  stop: 'Your piece waits over its square while you check.',
  warn: 'You get one warning here.',
  none: 'No warning here.',
}

export const leaves = (v: LandingView) => v.landing === 'loose' || v.elsewhere !== null

export function fadeOutcome(help: Help, yours: LandingView | null, warned: boolean): 'stop' | 'warn' | 'result' {
  if (!yours || !leaves(yours)) return 'result'
  if (help === 'stop') return 'stop'
  if (help === 'warn' && !warned) return 'warn'
  return 'result'
}

export const asks = (help: Help | null, yours: LandingView | null): yours is LandingView => help === 'stop' && yours !== null && yours.who !== ''

export const namesTaker = (v: LandingView, square: string | null) => (v.landing === 'safe' ? square === null : square !== null && v.takers.includes(square))

export const playedOut = (sentence: string) => sentence.replace('They can take', 'They take')

export const lost = (v: LandingView) => (v.wins.startsWith('It is mate') ? 'the game to mate' : `${v.wins.charAt(0).toLowerCase()}${v.wins.slice(1)}`.replace(/[:.].*$/, '').replace('they come', 'they came').replace('they promote', 'they promoted'))

const loses = (v: LandingView) => v.landing === 'loose' || v.landing === 'pawn-down'

export function outcomeFrames(v: LandingView): Frame[] {
  const at = (m: { from: string; to: string; fen: string }) => ({ fen: m.fen, lastMove: { from: m.from, to: m.to } })
  return [at(v), ...(loses(v) ? v.line.map(at) : [])]
}

const faulted = (v: LandingView) => v.engine === 'costs' || v.engine === 'better'

export function outcomeShapes(v: LandingView): Mark[] {
  const out: Mark[] = []
  if (loses(v) && v.capture) out.push({ orig: v.from, dest: v.to, brush: 'mistake' }, { orig: v.capture.from, dest: v.capture.to, brush: 'unchecked' })
  if (v.landing === 'even' && v.capture) {
    out.push({ orig: v.capture.from, dest: v.capture.to, brush: 'unchecked' })
    if (v.recapture) out.push({ orig: v.recapture.from, dest: v.recapture.to, brush: 'alsoHeld' })
  }
  if (v.landing === 'safe' && !v.elsewhere && !v.mate && !faulted(v)) out.push({ orig: v.to, brush: 'held' })
  if (v.elsewhere && !loses(v)) out.push({ orig: v.elsewhere.capture.from, dest: v.elsewhere.capture.to, brush: 'unchecked' })
  return out
}

export const stood = (v: LandingView) => (v.landing === 'safe' || v.landing === 'even') && !v.elsewhere && !v.mate && !faulted(v)

export const roomFor = (piece: string, n: number) => `There ${n === 1 ? 'was one square' : n === 2 ? 'were two squares' : 'were at least three squares'} where they couldn't win the ${piece} at once.`

export const listed = (xs: readonly string[], word: 'and' | 'or' = 'and') => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs[xs.length - 1]}`)

export function lifted(fen: string, square: string): { piece: string; color: 'white' | 'black'; fen: string } | null {
  try {
    const board = new Chess(fen)
    const p = board.remove(square as Square)
    return p ? { piece: p.type, color: p.color === 'w' ? 'white' : 'black', fen: board.fen() } : null
  } catch {
    return null
  }
}

export function piecesOf(fen: string, side: 'white' | 'black'): Array<{ square: string; piece: string }> {
  return new Chess(fen).board().flatMap(row => row.flatMap(p => (p && p.color === side[0] ? [{ square: p.square as string, piece: p.type as string }] : [])))
}

export const warning = (v: LandingView) => `Your ${v.landing === 'loose' ? v.piece : v.elsewhere!.piece} can be taken.`

export const PAWN_DOWN = 'and you come out a pawn down.'

export function landingHeadline(v: LandingView): string {
  if (v.mate && v.landing !== 'loose') return 'They have mate.'
  if (v.engine === 'good') return 'A good move.'
  if (v.engine === 'costs') return 'It costs you elsewhere.'
  if (v.engine === 'better') return 'There was a better move.'
  switch (v.landing) {
    case 'loose':
      return 'They take it.'
    case 'pawn-down':
      return v.sentence.endsWith(PAWN_DOWN) ? 'A pawn down.' : 'They come out ahead.'
    case 'even':
      return 'They can take, and it wins nothing.'
    case 'safe':
      if (!v.elsewhere) return `Your ${v.piece} can't be taken.`
      return v.elsewhere.piece === v.piece ? `That ${v.piece} can't be taken, the other can.` : `Your ${v.piece} can't be taken, your ${v.elsewhere.piece} can.`
    default:
      return v.elsewhere ? 'Something else hangs.' : 'A pawn or king move.'
  }
}

export function sanOf(fen: string, a: { from: string; to: string; promotion?: string }): string {
  try {
    return new Chess(fen).move({ from: a.from, to: a.to, promotion: a.promotion ?? 'q' }).san
  } catch {
    return `${a.from}${a.to}`
  }
}

export function framesOf(fen: string, line: readonly string[]): Frame[] {
  const board = new Chess(fen)
  const out: Frame[] = []
  try {
    for (const san of line) {
      const m = board.move(san)
      out.push({ fen: m.after, lastMove: { from: m.from, to: m.to } })
    }
  } catch {
  }
  return out
}

export function fenAfter(fen: string, from: string, to: string): string | null {
  try {
    return new Chess(fen).move({ from, to, promotion: 'q' }).after
  } catch {
    return null
  }
}
