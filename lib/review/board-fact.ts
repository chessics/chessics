import { Chess, type Move } from 'chess.js'
import type { Color } from '@/lib/supabase/types'
import { CAPTURE_PIECES } from '@/lib/board/played-capture'
import { PIECE_VALUE } from './material'

export interface FactMove { ply_number: number; san: string; fen_before: string; fen_after: string }

const A_PIECE = 2
const FOLLOW = 4
const MOST_FOLLOW = 10
const A_RUN = 3
const COUNT = ['', '', '', 'three', 'four', 'five', 'six']

const pieceName = (type: Move['piece']) => CAPTURE_PIECES[type][0]

function play(row: FactMove | undefined): Move | null {
  if (!row?.fen_before) return null
  try { return new Chess(row.fen_before).move(row.san) } catch { return null }
}

function material(fen: string | undefined, side: Move['color']): number | null {
  if (!fen) return null
  let sum = 0
  for (const ch of fen.split(' ')[0]) {
    const value = PIECE_VALUE[ch.toLowerCase() as Move['piece']]
    if (value === undefined) continue
    sum += (ch === ch.toLowerCase() ? 'b' : 'w') === side ? value : -value
  }
  return sum
}

function settled(byPly: ReadonlyMap<number, FactMove>, ply: number, from: number, side: Move['color']): number | null {
  let last = from
  while (play(byPly.get(last + 1))?.captured) last++
  const before = material(byPly.get(ply)?.fen_before, side)
  const after = material(byPly.get(last)?.fen_after, side)
  return before === null || after === null ? null : after - before
}

function fork(move: Move): string | null {
  if (move.piece === 'k' || move.promotion) return null
  const after = new Chess(move.after)
  if (after.isCheck() || after.isAttacked(move.to, after.turn())) return null
  const fields = after.fen().split(' ')
  fields[1] = move.color
  fields[3] = '-'
  const targets = new Chess(fields.join(' ')).moves({ square: move.to, verbose: true })
    .filter(m => m.captured && !m.promotion && CAPTURE_PIECES[m.captured][1] > CAPTURE_PIECES[move.piece][1])
    .map(m => pieceName(m.captured!))
  if (targets.length !== 2) return null
  return targets[0] === targets[1] ? `your ${targets[0]}s` : `your ${targets[0]} and ${targets[1]}`
}

function chase(byPly: ReadonlyMap<number, FactMove>, ply: number): number {
  let run = 0
  while (run * 2 < MOST_FOLLOW && /\+$/.test(byPly.get(ply + 1 + run * 2)?.san ?? '') && !play(byPly.get(ply + 2 + run * 2))?.captured) run++
  return run
}

export function followEnd(moves: readonly FactMove[], ply: number): number {
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  const run = chase(byPly, ply)
  const least = Math.max(FOLLOW, run >= A_RUN ? run * 2 - 1 : 0)
  let end = ply
  while (end - ply < MOST_FOLLOW && byPly.has(end + 1) && (end - ply < least || play(byPly.get(end + 1))?.captured)) end++
  return end
}

const ORDER = ['q', 'r', 'b', 'n', 'p'] as const
type Taken = { by: Move['color']; piece: typeof ORDER[number]; ply: number; square: string }

function pieces(list: readonly Taken[], queen: string): string | null {
  const parts = ORDER.flatMap(type => {
    const n = list.filter(t => t.piece === type).length
    if (!n) return []
    return [type === 'q' && n === 1 ? queen : n === 1 ? `a ${pieceName(type)}` : `${['', '', 'two', 'three', 'four'][n] ?? 'several'} ${pieceName(type)}s`]
  })
  return parts.length === 0 || parts.length > 2 ? null : parts.join(' and ')
}

export function materialFact(moves: readonly FactMove[], ply: number, color: Color, way: 'lost' | 'won',
  end = followEnd(moves, ply)): { clause: string; ply: number } | null {
  const fact = materialOver(moves, ply, color, way, end)
  return fact && { clause: `by move ${Math.ceil(fact.ply / 2)} you had ${way} ${fact.what}`, ply: fact.ply }
}

export function materialOver(moves: readonly FactMove[], ply: number, color: Color, way: 'lost' | 'won', end: number): { what: string; ply: number } | null {
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  if (end < followEnd(moves, ply) && play(byPly.get(end + 1))?.captured) return null
  const side = color === 'white' ? 'w' : 'b'
  let open: Taken[] = []
  for (let p = ply; p <= end; p++) {
    const move = play(byPly.get(p))
    if (!move || move.promotion) return null
    if (!move.captured) continue
    const last = open[open.length - 1]
    const taken: Taken = { by: move.color, piece: move.captured as Taken['piece'], ply: p, square: move.to }
    if (last && last.ply === p - 1 && last.square === move.to && PIECE_VALUE[last.piece] === PIECE_VALUE[taken.piece]) open = open.slice(0, -1)
    else open.push(taken)
  }
  for (const same of [(a: Taken, b: Taken) => a.piece === b.piece, (a: Taken, b: Taken) => PIECE_VALUE[a.piece] === PIECE_VALUE[b.piece]]) {
    for (const mine of open.filter(t => t.by === side)) {
      const theirs = open.find(t => t.by !== side && same(mine, t))
      if (theirs) open = open.filter(t => t !== mine && t !== theirs)
    }
  }
  const won = open.filter(t => t.by === side)
  const lost = open.filter(t => t.by !== side)
  const worth = (list: Taken[]) => list.reduce((sum, t) => sum + PIECE_VALUE[t.piece], 0)
  const net = worth(won) - worth(lost)
  if (way === 'lost' ? net >= 0 : net <= 0) return null
  const [main, back] = way === 'lost' ? [pieces(lost, 'your queen'), pieces(won, 'a queen')] : [pieces(won, 'their queen'), pieces(lost, 'your queen')]
  if (!main || (!back && (way === 'lost' ? won : lost).length > 0)) return null
  const last = open[open.length - 1].ply
  return { what: `${main}${back ? ` for ${back}` : ''}`, ply: last }
}

export function materialGain(moves: readonly FactMove[], color: Color): number | null {
  const side = color === 'white' ? 'w' : 'b'
  const before = material(moves[0]?.fen_before, side)
  const after = material(moves[moves.length - 1]?.fen_after, side)
  return before === null || after === null ? null : after - before
}

export interface Fact { clause: string; when: 'at once' | 'later' | 'also'; ply?: number }

export function costFact(moves: readonly FactMove[], ply: number, color: Color, end = followEnd(moves, ply)): Fact | null {
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  const own = play(byPly.get(ply))
  if (!own || own.color !== (color === 'white' ? 'w' : 'b')) return null
  const reply = play(byPly.get(ply + 1))
  const once = (clause: string): Fact => ({ clause, when: 'at once' })
  if (reply?.san.endsWith('#')) return once(`${reply.san} was checkmate`)
  if (reply) {
    const net = reply.captured ? settled(byPly, ply, ply + 1, own.color) : null
    if (reply.captured && reply.captured !== 'p' && net !== null && net <= -A_PIECE && -net >= PIECE_VALUE[reply.captured] - 1) {
      return once(`${reply.san} took your ${pieceName(reply.captured)}`)
    }
    const forked = fork(reply)
    if (forked) return once(`${reply.san} forked ${forked}`)
    const back = reply.captured ? play(byPly.get(ply + 2)) : null
    const next = back?.captured && back.to === reply.to ? play(byPly.get(ply + 3)) : null
    const later = next && end >= ply + 3 && fork(next)
    if (later) return once(`${next.san} then forked ${later}`)
    const lost = materialFact(moves, ply, color, 'lost', end)
    if (reply.captured === 'p' && net === -1 && lost?.clause.endsWith('lost a pawn')) return once(`${reply.san} took a pawn`)
    if (lost) return { ...lost, when: 'later' }
    const run = chase(byPly, ply)
    if (run >= A_RUN) return once(`${own.san} walked into ${COUNT[run] ?? 'a run of'} checks in a row`)
  }
  const rights = byPly.get(ply)!.fen_before.split(' ')[2] ?? ''
  if (own.piece === 'k' && !/^O-O/.test(own.san) && (own.color === 'w' ? /[KQ]/ : /[kq]/).test(rights)) return { clause: 'gave up castling', when: 'also' }
  return null
}

export function pieceWon(moves: readonly FactMove[], ply: number, color: Color): string | null {
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  const own = play(byPly.get(ply))
  if (!own?.captured || own.captured === 'p' || own.color !== (color === 'white' ? 'w' : 'b')) return null
  let first = ply
  while (play(byPly.get(first - 1))?.captured) first--
  const net = settled(byPly, first, ply, own.color)
  return net !== null && net >= A_PIECE && net >= PIECE_VALUE[own.captured] - 1 ? pieceName(own.captured) : null
}

export function takes(fen: string, san: string): string | null {
  const move = play({ ply_number: 0, san, fen_before: fen, fen_after: '' })
  if (!move?.captured || move.captured === 'p') return null
  const back = new Chess(move.after).moves({ verbose: true }).some(m => m.to === move.to)
  if (!back) return `taking the ${pieceName(move.captured)}`
  return move.captured === move.piece ? `trading ${pieceName(move.piece)}s`
    : PIECE_VALUE[move.captured] - PIECE_VALUE[move.piece] >= A_PIECE ? 'winning material' : null
}
