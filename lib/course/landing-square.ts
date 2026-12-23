import { Chess, type Move, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { captureGain, losablePieces, staticExchange, wonBy } from './board-habits'
import { everyMove, movesWhere } from './legal-moves'
import { mateThreat } from './mate-threat'
import { PAWN_DOWN } from './landing-flow'
import { haulAnswer } from './landing-grade'
import { plainLine, refutation, type DoubtDetail } from './verified-cases'

export type Landing = 'not-a-piece' | 'safe' | 'even' | 'pawn-down' | 'loose'

export const LOOSE = 2

export interface LineMove {
  from: string
  to: string
  san: string
  fen: string
}

export interface LandingCheck {
  move: LineMove & { piece: string }
  landing: Landing
  sentence: string
  capture: LineMove | null
  recapture: LineMove | null
  line: LineMove[]
  winning: Array<{ from: string; haul: string }>
  who: string
  wins: string
  takers: string[]
  elsewhere: { square: string; piece: string; capture: LineMove; sentence: string } | null
  mate: string | null
}

export const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const value = (t: string) => CAPTURE_PIECES[t as keyof typeof CAPTURE_PIECES][1] as number

const line = (m: Move): LineMove => ({ from: m.from, to: m.to, san: m.san, fen: m.after })

export function play(fen: string, move: { from: string; to: string; promotion?: string } | string): Move | null {
  try {
    return new Chess(fen).move(typeof move === 'string' ? move : { from: move.from, to: move.to, promotion: move.promotion ?? 'q' })
  } catch {
    return null
  }
}

export function capturesOn(fen: string, square: string): Move[] {
  try {
    return movesWhere(new Chess(fen), m => m.to === square && Boolean(m.captured))
  } catch {
    return []
  }
}

interface Weighed {
  m: Move
  gain: number
  refuted: DoubtDetail | null
  sprung?: DoubtDetail
}

const first = (a: Weighed, b: Weighed) =>
  Number(Boolean(a.refuted)) - Number(Boolean(b.refuted)) || b.gain - a.gain || value(a.m.piece) - value(b.m.piece) || a.m.san.localeCompare(b.m.san)

function weigh(fen: string, square: string, won: number): Weighed[] {
  return capturesOn(fen, square)
    .filter(m => !m.promotion || m.promotion === 'q')
    .map(m => {
      const full = captureGain(fen, m.from as Square, m.to as Square) ?? 0
      return { m, gain: full - won, refuted: full - won > 0 ? refutation(m, full) : null }
    })
    .sort(first)
}

function onTheBoard(m: Move, c: Weighed): Weighed {
  if (c.refuted) return c
  const pays = weigh(c.m.after, m.to, 0).filter(x => x.gain > 0)
  if (pays.length && pays.every(x => x.refuted) && cost(m, [c.m]) >= LOOSE && !paidElsewhere(m, [c.m], LOOSE - 1)) {
    return { ...c, gain: cost(m, [c.m]), sprung: pays[0].refuted! }
  }
  if (c.m.piece !== 'k' || c.gain < LOOSE) return c
  const paid = paidElsewhere(m, [c.m], LOOSE - 1)
  return paid && !lostAnyway(c.m, paid[1].to as Square) ? { ...c, gain: cost(m, paid) } : c
}

const lostAnyway = (c: Move, square: Square) =>
  everyMove(new Chess(c.before), o => !(o.from === c.from && o.to === c.to && o.promotion === c.promotion),
    o => staticExchange(o.after, o.from === square ? o.to : square) > 0)

function elsewhereOf(m: Move): LandingCheck['elsewhere'] {
  const won = wonBy(m)
  const squares = Array.from(losablePieces(m.after))
    .filter(s => s !== m.to && staticExchange(m.after, s) - won >= LOOSE)
    .sort()
  for (const square of squares) {
    const best = weigh(m.after, square, won)[0]
    if (!best || best.refuted || best.gain < LOOSE) continue
    const capture = best.m
    const piece = NAMES[capture.captured!]
    return { square, piece, capture: line(capture), sentence: `They can also win your ${piece} on ${square} with ${capture.san}.` }
  }
  return null
}

function pinnedOff(m: Move): { square: string; name: string } | null {
  const board = new Chess(m.after)
  const them = board.turn()
  const to = m.to as Square
  if (board.inCheck() || !board.isAttacked(to, them)) return null
  for (const p of board.board().flat()) {
    if (!p || p.color !== them || p.type === 'k') continue
    board.remove(p.square)
    const only = !board.isAttacked(to, them)
    board.put({ type: p.type, color: p.color }, p.square)
    if (only) return { square: p.square, name: NAMES[p.type] }
  }
  return null
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function whoTakes(all: Weighed[]): string {
  const names = all.map(c => `the ${NAMES[c.m.piece]} on ${c.m.from}`)
  if (names.length < 3) return `${cap(list(names))}.`
  const more = names.length - 1
  return `${cap(names[0])} and ${['', '', 'two', 'three', 'four'][more] ?? more} others.`
}

function settled(m: Move, exchange: Move[]): { lost: string; got: string; queen: 'mover' | 'them' | null } {
  const lost: string[] = []
  const got: string[] = m.captured ? [m.captured] : []
  let promoted: string | null = null
  let queen: 'mover' | 'them' | null = null
  exchange.forEach((x, i) => {
    const pawn = x.to === promoted
    ;(i % 2 ? got : lost).push(pawn ? 'p' : x.captured!)
    if (pawn) queen = promoted = null
    if (x.promotion) {
      promoted = x.to
      queen = i % 2 ? 'mover' : 'them'
    }
  })
  for (const p of [...lost]) {
    const at = got.indexOf(p)
    if (at < 0) continue
    got.splice(at, 1)
    lost.splice(lost.indexOf(p), 1)
  }
  const named = (xs: string[]) =>
    list(
      Array.from(new Set(xs))
        .sort((x, y) => value(y) - value(x))
        .map(p => {
          const n = xs.filter(x => x === p).length
          return n === 1 ? `a ${NAMES[p]}` : `${n === 2 ? 'two' : n === 3 ? 'three' : n} ${NAMES[p]}s`
        })
    )
  return { lost: named(lost), got: named(got), queen }
}

function tally(m: Move, exchange: Move[]): string {
  const { lost, got, queen } = settled(m, exchange)
  const said = !lost ? (got ? `you've won ${got}` : 'the trade is even') : got ? `you've given ${lost} for ${got}` : `you've lost ${lost}`
  return queen ? `${said} and ${queen === 'mover' ? 'you have' : 'they have'} a new queen` : said
}

function swapped(m: Move, exchange: Move[]): string {
  const { lost, got, queen } = settled(m, exchange)
  if (!lost || queen) return `They come out ahead: ${tally(m, exchange)}.`
  return got ? `${cap(lost)} for ${got}.` : `${cap(lost)}.`
}

const cost = (m: Move, line: Move[]) => line.reduce((sum, x, i) => sum + (i % 2 ? -1 : 1) * wonBy(x), -wonBy(m))

function paidElsewhere(m: Move, exchange: Move[], most: number): Move[] | null {
  for (let n = 1; n <= exchange.length; n += 2) {
    const sofar = exchange.slice(0, n)
    const last = sofar[n - 1]
    const lines = movesWhere(new Chess(last.after), x => Boolean(x.captured) && x.to !== m.to && (!x.promotion || x.promotion === 'q'))
      .filter(x => !mateThreat(x.after))
      .map(x => [...sofar, x, ...plainLine(x.after, x.to as Square).line])
      .filter(l => cost(m, l) <= most)
      .sort((p, q) => cost(m, p) - cost(m, q) || p.length - q.length || p[n].san.localeCompare(q[n].san))
    if (lines.length) return lines[0]
  }
  return null
}

function follows(m: Move, capture: Move, gain: number): Move[] {
  const exchange = [capture, ...plainLine(capture.after, m.to as Square).line]
  return (cost(m, exchange) - gain >= LOOSE && paidElsewhere(m, exchange, gain)) || exchange
}

function haul(m: Move, capture: Move, gain: number): string {
  if (capture.san.endsWith('#')) return 'is mate'
  const { lost, got, queen } = settled(m, follows(m, capture, gain))
  if (!lost.includes(NAMES[m.piece]) || queen === 'mover') return `takes the ${NAMES[m.piece]} and comes out ahead`
  return `wins ${lost} for ${got || 'nothing'}${queen ? ' and promotes' : ''}`
}

export function landingCheck(fen: string, move: { from: string; to: string; promotion?: string } | string): LandingCheck | null {
  const m = play(fen, move)
  if (!m) return null
  const name = NAMES[m.piece]
  const threat = mateThreat(m.after)
  const mate = threat ? (threat.endsWith('#') ? `But they mate with ${threat}.` : `But they can force mate, starting with ${threat}.`) : null
  const base = { move: { ...line(m), piece: name }, elsewhere: elsewhereOf(m), mate }
  if (m.piece === 'p' || m.piece === 'k') {
    const sentence = m.promotion
      ? `${m.san} promotes your pawn.`
      : m.piece === 'p'
        ? `${m.san} moves a pawn, so no piece lands anywhere new.`
        : `${m.san} moves your king, which can't be taken.`
    return { ...base, landing: 'not-a-piece', sentence, capture: null, recapture: null, line: [], winning: [], who: '', wins: '', takers: [] }
  }
  const shown = (moves: Move[]) => ({ capture: line(moves[0]), recapture: moves[1] ? line(moves[1]) : null, line: moves.map(line) })
  const all = weigh(m.after, m.to, wonBy(m)).map(c => (threat ? c : onTheBoard(m, c))).sort(first)
  if (!all.length) {
    const pin = pinnedOff(m)
    const why = pin ? `: their ${pin.name} on ${pin.square} is pinned` : ''
    return { ...base, landing: 'safe', sentence: `Nothing can take your ${name} on ${m.to}${why}.`, capture: null, recapture: null, line: [], winning: [], who: `Nothing${why}.`, wins: 'Nothing.', takers: pin ? [pin.square] : [] }
  }
  const winning = all.filter(c => c.gain >= LOOSE && !c.refuted).map(c => ({ from: c.m.from as string, haul: c.sprung ? `wins ${settled(m, [c.m]).lost} for ${settled(m, [c.m]).got || 'nothing'}` : haul(m, c.m, c.gain) }))
  const seen = { winning, who: whoTakes(all), takers: all.map(c => c.m.from as string) }
  const head = (c: Move) => `They can take your ${name} on ${m.to} with ${c.san}`
  const took = m.captured ? NAMES[m.captured] : null

  const trap = all.find(c => c.refuted)
  if (trap && (all[0].refuted || all[0].gain < 1)) {
    const { doubt, line: moves } = trap.refuted!
    const reply = moves[1]
    const then = doubt === 'promotion' ? `${reply.san} promotes` : reply.san.endsWith('#') ? `${reply.san} is mate` : `${reply.san} forces mate`
    return { ...base, landing: 'even', sentence: `${head(moves[0])}, but then ${then}.`, ...shown(moves), ...seen, wins: `Nothing: then ${then}.` }
  }

  const { m: capture, gain: loss, sprung } = all[0]
  if (sprung) {
    const [back, reply] = sprung.line
    const then = sprung.doubt === 'promotion' ? 'promotes' : reply.san.endsWith('#') ? 'is mate' : 'forces mate'
    return { ...base, landing: 'loose', sentence: `${head(capture)}, and if ${back.san}, ${reply.san} ${then}.`, ...shown([capture, back, reply]), ...seen, wins: `${cap(settled(m, [capture]).lost)}: if ${back.san}, ${reply.san} ${then}.` }
  }
  const best = weigh(capture.after, m.to, 0)[0]
  const back = best && (threat || !best.refuted) ? best.m : null
  const exchange = [capture, ...(best && !back ? [] : plainLine(capture.after, m.to as Square).line)]
  if (loss >= LOOSE) {
    const moves = follows(m, capture, loss)
    if (moves[0].san.endsWith('#')) {
      return { ...base, mate: null, landing: 'loose', sentence: `${head(moves[0])}, and that is mate.`, ...shown([moves[0]]), ...seen, wins: haulAnswer(winning[0].haul) }
    }
    const backs = capturesOn(moves[0].after, m.to)
    const most = Math.max(...backs.map(x => captureGain(moves[0].after, x.from as Square, m.to as Square, false) ?? 0))
    const sentence =
      moves.length > 2 || (moves.length === 2 && (took || moves[0].promotion || moves[1].to !== m.to))
        ? `After ${moves.map(x => x.san).join(' ')}, ${tally(m, moves)}.`
        : moves.length === 2
          ? `${head(moves[0])}, and ${moves[1].san} wins back only a ${NAMES[moves[0].piece]}.`
          : backs.length
            ? `${head(moves[0])}, and taking back ${most < 0 ? 'would cost you more' : 'wins nothing back'}.`
            : took
              ? `${head(moves[0])}, and you took only a ${took} there.`
              : `${head(moves[0])} and win it for nothing.`
    return { ...base, landing: 'loose', sentence, ...shown(moves), ...seen, wins: haulAnswer(winning[0].haul) }
  }
  const landing = loss >= 1 ? 'pawn-down' : 'even'
  if (cost(m, exchange) > Math.max(loss, 0)) {
    const moves = paidElsewhere(m, exchange, Math.max(loss, 0))
    if (!moves) return { ...base, landing, sentence: `${head(capture)}, but you win material back elsewhere.`, ...shown([capture]), ...seen, wins: 'Nothing: you win it back elsewhere.' }
    const after = `after ${moves.map(x => x.san).join(' ')}, ${tally(m, moves)}`
    const then =
      moves.length === 2 && landing === 'even' && !moves[1].promotion
        ? `then ${moves[1].san} ${moves[1].san.endsWith('#') ? 'is mate' : `takes their ${NAMES[moves[1].captured!]}`}`
        : null
    return {
      ...base,
      landing,
      sentence: then ? `${head(capture)}, but ${then}.` : `${cap(after)}.`,
      ...shown(moves),
      ...seen,
      wins: landing === 'even' ? `Nothing: ${then ?? after}.` : swapped(m, moves),
    }
  }
  if (landing === 'pawn-down') {
    const { lost, got } = settled(m, exchange)
    const sentence = lost === 'a pawn' && !got ? `${head(capture)}, ${PAWN_DOWN}` : `After ${exchange.map(x => x.san).join(' ')}, ${tally(m, exchange)}.`
    return { ...base, landing, sentence, ...shown(exchange), ...seen, wins: swapped(m, exchange) }
  }
  const sentence =
    back && !(took && value(m.captured!) >= value(m.piece))
      ? `${head(capture)}, but ${back.san} takes back.`
      : took
        ? `${head(capture)}, but you took a ${took} there first.`
        : `${head(capture)}, but it wins them nothing.`
  const why = back && sentence.endsWith('takes back.') ? `: ${back.san} takes back` : took ? `: you took a ${took} there first` : ''
  return { ...base, landing, sentence, ...shown(back ? [capture, back] : [capture]), ...seen, wins: `Nothing${why}.` }
}

export const leavesPiece = (c: LandingCheck) => c.landing === 'loose' || c.elsewhere !== null
