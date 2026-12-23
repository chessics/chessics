import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { captureGain, losablePieces, staticExchange, wonBy } from './board-habits'
import { landingCheck } from './landing-square'
import { movesWhere } from './legal-moves'
import { mateThreat } from './mate-threat'
import { refutation } from './verified-cases'
import { chapterOf, type CourseGame, type CourseMove } from './course'
import type { Color } from '../supabase/types'

export type SweepVerdict = 'hangs' | 'safe'

export interface SweepItem {
  gameId: string
  ply: number
  fen: string
  color: Color
  from: Square
  to: Square
  piece: PieceSymbol
  took: PieceSymbol | null
  verdict: SweepVerdict
  loss: number
}

export type SweepAnswer = { answer: 'safe' } | { answer: 'taken'; capturer: Square }

export type SweepOutcome = 'correct' | 'missed' | 'false_alarm' | 'wrong_piece'

export interface SweepResult {
  outcome: SweepOutcome
  correct: boolean
  verdict: SweepVerdict
  pieces: { square: string; type: PieceSymbol }[]
  move: { from: string; to: string }
  line: { from: string; to: string }[]
  sentence: string
  pick: string | null
  said: string
}

export const SWEEP_RESULT_KEYS = ['outcome', 'correct', 'verdict', 'pieces', 'move', 'line', 'sentence', 'pick', 'said'] as const satisfies readonly (keyof SweepResult)[]

export interface SweepItemPublic {
  ref: string
  orientation: Color
  board: string
  hidden: string[]
  move: { from: string; to: string }
  piece: string
  took: string | null
  peeks: number
}

export const SWEEP_PUBLIC_KEYS = ['ref', 'orientation', 'board', 'hidden', 'move', 'piece', 'took', 'peeks'] as const satisfies readonly (keyof SweepItemPublic)[]

export const SWEEP_PEEKS = 3
const HANGS = 2

const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const pieceName = (p: PieceSymbol) => NAMES[p]
const value = (p: PieceSymbol) => CAPTURE_PIECES[p][1]
const RANK: Record<PieceSymbol, number> = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }

const isMine = (row: Pick<CourseMove, 'ply_number'>, color: Color) => (row.ply_number % 2 === 1) === (color === 'white')

function replay(row: Pick<CourseMove, 'san' | 'fen_before' | 'fen_after'>): Move | null {
  try {
    const move = new Chess(row.fen_before).move(row.san, { strict: true })
    return move.after === row.fen_after ? move : null
  } catch {
    return null
  }
}

function capturesOnto(fen: string, square: Square): Move[] {
  return movesWhere(new Chess(fen), m => m.to === square && Boolean(m.captured) && (!m.promotion || m.promotion === 'q'))
}

function rank<T extends { move: Move; gain: number }>(a: T, b: T): number {
  return b.gain - a.gain || RANK[a.move.piece] - RANK[b.move.piece] || (a.move.from < b.move.from ? -1 : 1)
}

export function sweepItemFrom(row: CourseMove, color: Color): SweepItem | null {
  if (!isMine(row, color)) return null
  const move = replay(row)
  if (!move || move.piece === 'p' || move.piece === 'k') return null
  const after = new Chess(move.after)
  if (after.isGameOver()) return null
  const to = move.to as Square
  const took = move.captured ?? null
  const won = wonBy(move)
  const captures = capturesOnto(move.after, to)
  for (const c of captures) {
    if (captureGain(move.after, c.from as Square, to, true) !== captureGain(move.after, c.from as Square, to, false)) return null
  }
  const loss = staticExchange(move.after, to) - won
  if (loss > 0 && loss < HANGS) return null
  if (loss < HANGS && Array.from(losablePieces(move.after)).some(s => s !== to)) return null
  if (mateThreat(move.after)) return null
  if (captures.length) {
    const check = landingCheck(row.fen_before, row.san)!
    if ((check.landing === 'loose') !== loss >= HANGS || check.line.some(x => x.to !== to)) return null
  }
  return {
    gameId: row.game_id,
    ply: row.ply_number,
    fen: move.after,
    color,
    from: move.from as Square,
    to,
    piece: move.piece,
    took,
    verdict: loss >= HANGS ? 'hangs' : 'safe',
    loss,
  }
}

export function sweepPool(games: CourseGame[], moves: CourseMove[]): SweepItem[] {
  const byId = new Map(games.map(g => [g.id, g]))
  const out: SweepItem[] = []
  for (const row of moves) {
    const color = byId.get(row.game_id)?.user_color
    if (!color) continue
    const item = sweepItemFrom(row, color)
    if (item && (item.verdict === 'safe' || chapterOf(row, undefined, color) === 'moved')) out.push(item)
  }
  const at = (id: string) => byId.get(id)?.played_at ?? ''
  return out.sort((a, b) => (at(b.gameId) < at(a.gameId) ? -1 : at(b.gameId) > at(a.gameId) ? 1 : a.gameId < b.gameId ? -1 : a.gameId > b.gameId ? 1 : a.ply - b.ply))
}

export function hiddenSquares(item: Pick<SweepItem, 'fen' | 'color'>): Square[] {
  const theirs = item.color === 'white' ? 'b' : 'w'
  const out: Square[] = []
  for (const row of new Chess(item.fen).board()) for (const p of row) if (p && p.color === theirs) out.push(p.square)
  return out.sort()
}

export const SET_MIN_HIDDEN = 5

export function sweepSet(pool: SweepItem[], size = 6, hangs = 2): SweepItem[] {
  const used = new Set<string>()
  const take = (list: SweepItem[], n: number) => {
    const out: SweepItem[] = []
    for (const item of list) {
      if (out.length >= n) break
      if (used.has(item.gameId) || hiddenSquares(item).length < SET_MIN_HIDDEN) continue
      used.add(item.gameId)
      out.push(item)
    }
    return out
  }
  const h = take(pool.filter(i => i.verdict === 'hangs'), hangs)
  const safe = pool.filter(i => i.verdict === 'safe')
  const contested = take(safe.filter(i => capturesOnto(i.fen, i.to).length > 0), Math.ceil((size - h.length) / 2))
  const quiet = take(safe.filter(i => capturesOnto(i.fen, i.to).length === 0), size - h.length - contested.length)
  const s = [...contested, ...quiet]
  if (s.length + h.length < size) s.push(...take(safe, size - h.length - s.length))
  const out: SweepItem[] = []
  while (out.length < size && (s.length || h.length)) {
    const want = out.length % 3 === 1 ? h : s
    const next = want.shift() ?? (want === h ? s : h).shift()
    if (next) out.push(next)
  }
  return out
}

export function publicSweepItem(item: SweepItem, ref: string): SweepItemPublic {
  const mine = item.color === 'white' ? 'w' : 'b'
  const shown = new Chess(item.fen)
  for (const row of shown.board()) for (const p of row) if (p && p.color !== mine) shown.remove(p.square)
  return {
    ref,
    orientation: item.color,
    board: shown.fen().split(' ')[0],
    hidden: hiddenSquares(item),
    move: { from: item.from, to: item.to },
    piece: pieceName(item.piece),
    took: item.took ? pieceName(item.took) : null,
    peeks: SWEEP_PEEKS,
  }
}

export function peekAt(item: SweepItem, square: string): PieceSymbol | null {
  if (!(hiddenSquares(item) as string[]).includes(square)) return null
  return new Chess(item.fen).get(square as Square)?.type ?? null
}

interface Ranked {
  move: Move
  gain: number
  refuted: boolean
}

function rankedCaptures(item: SweepItem): Ranked[] {
  return capturesOnto(item.fen, item.to)
    .map(move => {
      const gain = captureGain(item.fen, move.from as Square, item.to, true)!
      return { move, gain, refuted: gain > 0 && refutation(move, gain) !== null }
    })
    .sort((a, b) => Number(a.refuted) - Number(b.refuted) || rank(a, b))
}

export function exchangeLine(fen: string, first: Move): Move[] {
  const line = [first]
  let last = first
  while (line.length < 4) {
    const replies = capturesOnto(last.after, last.to as Square)
      .map(move => ({ move, gain: captureGain(last.after, move.from as Square, last.to as Square, false)! }))
      .sort(rank)
    if (!replies.length || replies[0].gain <= 0) break
    last = replies[0].move
    line.push(last)
  }
  return line
}

const on = (m: Move) => `the ${NAMES[m.piece]} on ${m.from}`
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function squareSentence(item: SweepItem, capture: Ranked | null, line: Move[]): string {
  const yours = `your ${NAMES[item.piece]}`
  if (!capture) return `Nothing of theirs can take ${yours} on ${item.to}.`
  const who = cap(on(capture.move))
  const won = item.took ? value(item.took) : 0
  if (item.verdict === 'hangs') {
    if (line.length > 1) return `${who} takes ${yours}, and taking back doesn't make up for it.`
    const answers = capturesOnto(capture.move.after, item.to)
    if (!answers.length) return item.took ? `${who} takes ${yours}, and you only got a ${NAMES[item.took]}.` : `${who} takes ${yours}, and you can't take back.`
    const most = Math.max(...answers.map(m => captureGain(capture.move.after, m.from as Square, item.to, false)!))
    return most < 0 ? `${who} takes ${yours}, and taking back would lose you more.` : `${who} takes ${yours}, and taking back wins nothing back.`
  }
  if (item.took && capture.gain > 0 && capture.gain <= won) return `${who} can take ${yours} back, but you already took a ${NAMES[item.took]} for it.`
  if (line.length > 1) return `${who} can take ${yours}, but your ${NAMES[line[1].piece]} on ${line[1].from} takes back.`
  return `${who} can take ${yours}, but it wins them nothing.`
}

function pickSentence(item: SweepItem, square: Square, named: Ranked | null): string | null {
  if (named && named.move.from === square) return null
  const p = new Chess(item.fen).get(square)
  if (!p) return null
  const who = `the ${NAMES[p.type]} on ${square}`
  const c = rankedCaptures(item).find(r => r.move.from === square)
  if (!c) return `${cap(who)} can't take it.`
  if (c.refuted) return `Taking with ${who} lets you mate or promote.`
  const net = c.gain - (item.took ? value(item.took) : 0)
  if (net >= HANGS) return `${cap(who)} wins it too.`
  return `Taking with ${who} doesn't win them material.`
}

export function judgeSweep(item: SweepItem, a: SweepAnswer): SweepResult {
  const ranked = rankedCaptures(item)
  const won = item.took ? value(item.took) : 0
  const winners = ranked.filter(r => r.gain - won >= HANGS && !r.refuted).map(r => r.move.from)
  let outcome: SweepOutcome
  if (item.verdict === 'hangs') outcome = a.answer === 'safe' ? 'missed' : winners.includes(a.capturer) ? 'correct' : 'wrong_piece'
  else outcome = a.answer === 'safe' ? 'correct' : 'false_alarm'
  const named = (a.answer === 'taken' && ranked.find(r => r.move.from === a.capturer && winners.includes(r.move.from))) || ranked[0] || null
  const line = named ? exchangeLine(item.fen, named.move) : []
  const theirs = item.color === 'white' ? 'b' : 'w'
  const pieces: SweepResult['pieces'] = []
  for (const row of new Chess(item.fen).board()) for (const p of row) if (p && p.color === theirs) pieces.push({ square: p.square, type: p.type })
  pieces.sort((x, y) => (x.square < y.square ? -1 : 1))
  const picked = a.answer === 'taken' ? new Chess(item.fen).get(a.capturer) : null
  return {
    outcome,
    correct: outcome === 'correct',
    verdict: item.verdict,
    pieces,
    move: { from: item.from, to: item.to },
    line: line.map(m => ({ from: m.from, to: m.to })),
    sentence: squareSentence(item, named, line),
    pick: a.answer === 'taken' ? pickSentence(item, a.capturer, named) : null,
    said: a.answer === 'safe' ? 'You said safe.' : `You said the ${picked ? NAMES[picked.type] : 'piece'} on ${a.capturer} wins it.`,
  }
}
