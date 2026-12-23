import { Chess, type Move, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { staticExchange } from './board-habits'
import { mateThreat } from './mate-threat'

export type Doubt = 'mate' | 'promotion' | 'exchange'

const LOOSE = 2

const value = (m: Move) => (m.captured ? CAPTURE_PIECES[m.captured][1] : 0)
  + (m.promotion ? CAPTURE_PIECES[m.promotion][1] - 1 : 0)

export function plainLine(fen: string, square: Square): { net: number; line: Move[] } {
  let top: { net: number; line: Move[] } = { net: 0, line: [] }
  for (const m of new Chess(fen).moves({ verbose: true })) {
    if (m.to !== square || !m.captured) continue
    const reply = plainLine(m.after, square)
    const net = value(m) - reply.net
    if (net > top.net) top = { net, line: [m, ...reply.line] }
  }
  return top
}

export const plainExchange = (fen: string, square: Square) => plainLine(fen, square).net

function promotionBack(fen: string): { net: number; move: Move | null } {
  let best: { net: number; move: Move | null } = { net: 0, move: null }
  for (const m of new Chess(fen).moves({ verbose: true })) {
    if (!m.promotion) continue
    const net = value(m) - plainExchange(m.after, m.to as Square)
    if (net > best.net) best = { net, move: m }
  }
  return best
}

function play(fen: string, move: { from: string; to: string; promotion?: string } | string): Move | null {
  try {
    return new Chess(fen).move(move)
  } catch {
    return null
  }
}

export interface DoubtDetail {
  doubt: Doubt
  line: Move[]
}

export function explainDoubt(fenBefore: string, move: { from: string; to: string; promotion?: string } | string): DoubtDetail | null {
  const played = play(fenBefore, move)
  if (!played || played.piece === 'p' || played.piece === 'k') return null
  const to = played.to as Square
  const won = value(played)
  const rule = staticExchange(played.after, to) - won >= LOOSE
  const plain = plainLine(played.after, to)
  if (rule !== plain.net - won >= LOOSE) return { doubt: 'exchange', line: plain.line }
  if (!rule) return null

  const winning = new Chess(played.after).moves({ verbose: true })
    .filter(m => m.to === to && m.captured)
    .map(m => ({ m, gain: value(m) - plainExchange(m.after, to) }))
    .filter(({ gain }) => gain - won >= LOOSE)
  let mate: DoubtDetail | null = null
  let promotion: DoubtDetail | null = null
  for (const { m, gain } of winning) {
    const r = refutation(m, gain)
    if (!r) return null
    if (r.doubt === 'mate') mate ??= r
    else promotion ??= r
  }
  return mate ?? promotion
}

export function refutation(m: Move, gain: number): DoubtDetail | null {
  const threat = mateThreat(m.after)
  if (threat) return { doubt: 'mate', line: [m, new Chess(m.after).move(threat)] }
  const back = promotionBack(m.after)
  return back.move && back.net >= gain ? { doubt: 'promotion', line: [m, back.move] } : null
}

export const labelDoubt = (fenBefore: string, move: { from: string; to: string; promotion?: string } | string): Doubt | null =>
  explainDoubt(fenBefore, move)?.doubt ?? null

export const showable = (fenBefore: string, move: { from: string; to: string; promotion?: string } | string) =>
  labelDoubt(fenBefore, move) === null
