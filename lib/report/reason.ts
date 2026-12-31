import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { staticExchange } from '../course/board-habits'
import { covers } from './names'

export type ReasonKind =
  | 'mate'
  | 'guard'
  | 'pin'
  | 'moved'
  | 'lastmove'
  | 'left'
  | 'fork'
  | 'trapped'
  | 'threat'
  | 'pawn'
  | 'promotes'
  | 'later'
  | 'free'
  | 'matemissed'
  | 'winmissed'
  | 'attack'
  | 'only'
  | 'none'

export interface Reason {
  kind: ReasonKind
  piece: PieceSymbol | null
  square: Square | null
  reply: { san: string; from: Square; to: Square } | null
  taker: { piece: PieceSymbol; from: Square } | null
  by: { san: string; from: Square; to: Square } | null
  with: PieceSymbol | null
  check: boolean
  moves: number | null
  lost: number
}

export interface Line { moves: readonly string[]; cp: number }

export interface ReasonInput {
  fenBefore: string
  san: string
  reply: Line
  best: readonly Line[]
  pass: Line | null
  lastTo: Square | null
}

export const MATE = 10_000
const MATE_IN = 5
const moveOf = (m: Move) => ({ san: m.san, from: m.from, to: m.to })
const V = (p: PieceSymbol) => CAPTURE_PIECES[p][1] as number
const PLIES = 12
const LONG_PLIES = 16
const THREAT_CP = 150
const ONLY_CP = 100
const WORSE_CP = -50

const other = (c: 'w' | 'b') => (c === 'w' ? 'b' : 'w')
const exchange = (fen: string, square: Square) => staticExchange(fen, square, false)
const men = (b: Chess, c?: 'w' | 'b') => b.board().flat().filter((p): p is NonNullable<typeof p> => !!p && (!c || p.color === c))
const attackers = (b: Chess, square: Square, by: 'w' | 'b') => men(b, by).filter((p) => covers(b, p.square, square)).map((p) => p.square)
const balance = (b: Chess, me: 'w' | 'b') => men(b).reduce((n, p) => n + (p.color === me ? 1 : -1) * V(p.type), 0)
export function passTurn(fen: string): string {
  const f = fen.split(' ')
  f[1] = f[1] === 'w' ? 'b' : 'w'
  f[3] = '-'
  return f.join(' ')
}

export function playLine(fen: string, moves: readonly string[], plies = PLIES): Move[] {
  const b = new Chess(fen)
  const out: Move[] = []
  for (const u of moves.slice(0, plies)) {
    try { out.push(b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })) } catch { break }
  }
  return out
}

function netOf(start: string, line: readonly Move[], me: 'w' | 'b'): number {
  const base = balance(new Chess(start), me)
  const loud = (m: Move | undefined) => !!m && (!!m.captured || !!m.promotion || /[+#]/.test(m.san))
  for (let i = line.length - 1; i >= 0; i--) {
    const m = line[i]!
    if (!loud(line[i + 1]) && !(m.captured && exchange(m.after, m.to) > 0)) return balance(new Chess(m.after), me) - base
  }
  return line.length ? balance(new Chess(line[line.length - 1]!.after), me) - base : 0
}

export function isTrapped(fen: string, square: Square, deep = true, least = 2): boolean {
  const b = new Chess(fen)
  const p = b.get(square)
  if (!p || p.type === 'k' || p.type === 'p' || p.color !== b.turn() || b.inCheck()) return false
  if (exchange(passTurn(fen), square) < least) return false
  return b.moves({ square, verbose: true }).every((m) => {
    const won = m.captured ? V(m.captured) : 0
    if (exchange(m.after, m.to) - (won > 1 ? won : 0) >= 2) return true
    if (!deep || won > 0 || m.san.includes('+')) return false
    return new Chess(m.after).moves({ verbose: true }).some((n) => !n.captured && !n.promotion && covers(new Chess(n.after), n.to, m.to) && exchange(n.after, n.to) === 0 && isTrapped(n.after, m.to, false, p.type === 'r' ? 3 : 2))
  })
}

interface Fight { ply: number; square: Square; home: Square | null; piece: PieceSymbol; by: Move; cost: number; tookBack: boolean;  walked: boolean;  traded: boolean }

function fights(line: readonly Move[], after: Chess, me: 'w' | 'b'): Fight[] {
  const home = new Map<Square, Square>(men(after, me).map((p) => [p.square, p.square]))
  const quiet = new Set<Square>()
  const fed = new Set<Square>()
  const out: Fight[] = []
  let open: Fight | null = null
  line.forEach((m, ply) => {
    if (open && m.to !== open.square) open = null
    if (m.color === me) {
      if (open && m.captured) { open.cost -= V(m.captured); open.tookBack = true }
      const h = home.get(m.from)
      home.delete(m.from)
      if (h) home.set(m.to, h)
      quiet.delete(m.from)
      if (fed.delete(m.from) || m.captured === 'p') fed.add(m.to)
      const past = m.captured === 'p' && out.find((f) => f !== open && f.piece === 'p' && f.square === m.to)
      if (past) past.traded = true
      if (!m.captured) quiet.add(m.to)
      return
    }
    if (!m.captured) return
    if (open) open.cost += V(m.captured)
    else out.push((open = { ply, square: m.to, home: home.get(m.to) ?? null, piece: m.captured, by: m, cost: V(m.captured), tookBack: false, walked: quiet.has(m.to), traded: m.captured === 'p' && fed.has(m.to) }))
    home.delete(m.to)
    quiet.delete(m.to)
    fed.delete(m.to)
  })
  return out
}

export function reasonFor(input: ReasonInput): Reason {
  const none: Reason = { kind: 'none', piece: null, square: null, reply: null, taker: null, by: null, with: null, check: false, moves: null, lost: 0 }
  let move: Move
  try { move = new Chess(input.fenBefore).move(input.san) } catch { return none }
  const line = playLine(move.after, input.reply.moves)
  const first = line[0]
  if (!first) return none
  const me = move.color, them = other(me)
  const before = new Chess(input.fenBefore), after = new Chess(move.after)
  const won = (move.captured ? V(move.captured) : 0) + (move.promotion ? V(move.promotion) - 1 : 0)
  const net = won + netOf(move.after, line, me)
  const make = (kind: ReasonKind, square: Square | null = null, piece: PieceSymbol | null = square && after.get(square) ? after.get(square)!.type : null, more: Partial<Reason> = {}): Reason => {
    const can = square && exchange(move.after, square) >= 1 ? attackers(after, square, them).filter((s) => after.moves({ square: s, verbose: true }).some((m) => m.to === square)).sort((a, b) => V(after.get(a)!.type) - V(after.get(b)!.type))[0] : undefined
    const taker = square && first.captured && first.to === square ? { piece: first.piece, from: first.from } : can ? { piece: after.get(can)!.type, from: can } : null
    return { ...none, kind, piece, square, reply: moveOf(first), taker, lost: Math.max(0, -net), ...more }
  }
  if (input.reply.cp >= MATE - MATE_IN) return make('mate', null, null, { moves: MATE - input.reply.cp })

  const passed = before.inCheck() ? null : passTurn(input.fenBefore)
  const was = (sq: Square) => (passed ? exchange(passed, sq) : null)
  const now = (sq: Square) => exchange(move.after, sq)
  const all = fights(line, after, me)
  const early = all.filter((f): f is Fight & { home: Square } => f.ply <= 2 && f.home !== null)
  const uncovered = (sq: Square) => {
    const left = attackers(before, sq, me).some((g) => !covers(after, g === move.from ? move.to : g, sq))
    return left || attackers(after, sq, them).some((a) => !covers(before, a, sq))
  }

  const pinned = (f: Fight) => {
    const b = new Chess(f.by.after)
    if (b.inCheck() || f.tookBack) return false
    const guards = attackers(b, f.square, me).filter((s) => b.get(s)!.type !== 'k')
    const stuck = guards.filter((s) => !b.moves({ square: s, verbose: true }).some((m) => m.to === f.square))
    return stuck.length > 0
  }

  if (net <= -1) {
    for (const f of early) {
      if (f.home !== f.square || f.square === move.to || f.cost < 1 || !uncovered(f.square)) continue
      const past = was(f.square)
      const kingLeft = move.piece === 'k' && f.piece === 'p' && covers(before, move.from, f.square)
      if (kingLeft || (now(f.square) >= 1 && (past === null || past < now(f.square)))) return make('guard', f.square)
    }
    for (const f of early) if (f.cost >= 1 && pinned(f)) return make('pin', f.home, f.piece)
  }
  if (net <= -2 || (net === -1 && first.to === move.to)) {
    const taken = all[0]
    if (taken && taken.ply === 0 && taken.square === move.to && move.piece !== 'p' && taken.cost - won >= 2) {
      if (now(move.to) - won < 2 && line.some((m) => m.color === them && m.promotion)) return make('promotes')
      return make('moved', move.to)
    }
    for (const f of early) {
      if (f.piece === 'p' || f.home !== f.square || now(f.square) - (f.square === move.to ? won : 0) < 2) continue
      if (f.square === move.to) return make('moved', f.square)
      if ((was(f.square) ?? 0) < 2) continue
      return make(input.lastTo !== null && covers(before, input.lastTo, f.square) ? 'lastmove' : 'left', f.square)
    }
  }
  if (net <= -2) {
    const victims = all.filter((f) => f.piece !== 'p' && f.cost >= 2 && f.ply >= 2 && f.ply <= 4)
    for (const f of victims) {
      const hit = line[f.ply - 2]!
      const reply = line[f.ply - 1]!
      if (f.cost - (reply.captured && reply.captured !== 'p' ? V(reply.captured) : 0) < 2) continue
      const at = new Chess(hit.after)
      const targets = men(at, me).filter((p) => p.type !== 'p' && p.type !== 'k' && covers(at, hit.to, p.square) && exchange(passTurn(hit.after), p.square) >= 1)
        .map((p) => ({ type: p.type, square: p.square, home: homeOf(line, hit, p.square, after, me) ?? p.square }))
      if (targets.length && (at.inCheck() || targets.length >= 2)) {
        const t = targets.find((x) => x.home === f.home) ?? targets.find((x) => all.some((g) => g.home === x.home)) ?? bared(hit, f, after, line, me)
        if (t) {
          const second = at.inCheck() ? 'k' : targets.filter((x) => x.home !== t.home).sort((a, b) => V(b.type) - V(a.type))[0]!.type
          return make('fork', t.home, t.type, { by: moveOf(hit), with: second })
        }
      }
      if (isTrapped(hit.after, f.square)) return make('trapped', f.home ?? f.square, f.piece, { by: moveOf(hit) })
    }
  }
  const at = new Chess(first.after)
  const both = men(at, me).filter((p) => p.type !== 'p' && p.type !== 'k' && covers(at, first.to, p.square) && exchange(passTurn(first.after), p.square) >= 2).sort((a, b) => V(b.type) - V(a.type))
  if (net <= -2 && both.length >= 2 && !at.inCheck()) return make('fork', both[1]!.square, both[1]!.type, { by: moveOf(first), with: both[0]!.type })
  const cornered = men(at, me).find((p) => (covers(at, first.to, p.square) || p.square === move.to) && isTrapped(first.after, p.square))
  if (cornered) return make('trapped', cornered.square, cornered.type, { by: moveOf(first) })

  const pawnTaken = first.captured && first.to === move.to && move.piece === 'p' && !move.captured && now(move.to) >= 1
  if (pawnTaken && net <= -1) return make('pawn', move.to, 'p')
  if (line.some((m) => m.color === them && m.promotion)) return make('promotes')

  const [top, next] = input.best
  const better = top ? playLine(input.fenBefore, top.moves) : []
  const gain = better.length ? netOf(input.fenBefore, better, me) : 0
  const take = better[0]
  const only = !!top && !!next && top.cp - next.cp >= ONLY_CP
  const still = !!take?.captured && line.slice(0, 4).some((m) => m.color === me && m.to === take.to && m.captured === take.captured)
  if (take?.captured && take.to !== move.to && take.captured !== 'p' && only && gain - net >= 2 && !still && exchange(input.fenBefore, take.to) >= 2) return make('free', take.to, take.captured)
  const matemissed = !!top && top.cp >= MATE - MATE_IN

  if (input.pass && input.pass.moves[0] === input.reply.moves[0] && input.pass.cp >= THREAT_CP && !matemissed && !(only && next!.cp <= -THREAT_CP)) {
    const theirs = playLine(passed!, input.pass.moves)
    const t = theirs[0]
    if (t?.captured === 'p' && exchange(passed!, t.to) >= 1) {
      if (net <= -1) return make('pawn', t.to, 'p')
    } else if (t?.captured && net <= -1 && after.get(t.to)?.type === t.captured && exchange(passed!, t.to) >= 2 && now(t.to) >= 2) {
      return make(input.lastTo !== null && covers(before, input.lastTo, t.to) ? 'lastmove' : 'left', t.to)
    } else if (t && (t.captured || t.san.includes('+') || (t.piece !== 'k' && (netOf(passed!, theirs, me) <= -1 || net <= -3)))) return make('threat')
  }

  const settled = won + netOf(move.after, line[line.length - 1]?.captured ? line.slice(0, -1) : line, me)
  const later = all.find((f) => f.piece !== 'p' && f.ply >= 2 && f.ply <= 4 && f.cost >= 2)
  if (later && settled <= -3 && net <= -3 && !(all[0]!.ply === 0 && all[0]!.cost - won >= 3)) return make('later', later.home ?? later.square, later.piece)

  if (matemissed) return make('matemissed')
  if (only && !still && gain >= 2 && gain - net >= 2 && fights(better, before, them).some((f) => f.piece !== 'p' && f.cost >= 2 && f.ply <= 6)) return make('winmissed')
  if (net <= -1) {
    const pawn = all.find((f) => f.piece === 'p' && f.cost >= 1 && f.ply <= 4 && !f.walked && !f.traded && !(f.square === move.to && move.captured))
    if (pawn && !(only && pawn.ply > 2)) return make('pawn', pawn.home ?? pawn.square, 'p')
  }
  const cap = all[0]
  if (cap && cap.ply === 0 && cap.cost >= 1 && !(cap.square === move.to && move.captured) && pinned(cap)) return make('pin', cap.home ?? cap.square, cap.piece)
  if (only && take) {
    const b = new Chess(take.after)
    const hits = men(b, them).some((p) => p.type !== 'p' && p.type !== 'k' && covers(b, take.to, p.square) && !covers(before, take.from, p.square) && exchange(passTurn(take.after), p.square) >= 1)
    if (b.inCheck() || hits) return make('attack', null, null, { check: b.inCheck() })
  }
  if (input.pass && input.pass.moves[0] === input.reply.moves[0] && input.pass.cp >= THREAT_CP && first.piece !== 'k') return make('threat')
  if (playLine(move.after, input.reply.moves, LONG_PLIES).some((m) => m.color === them && m.promotion)) return make('promotes')
  if (only && next!.cp <= WORSE_CP) return make('only')
  return make('none')
}

function bared(hit: Move, f: Fight, after: Chess, line: readonly Move[], me: 'w' | 'b'): { type: PieceSymbol; square: Square; home: Square } | null {
  const was = new Chess(hit.before), at = new Chess(hit.after), p = at.get(f.square)
  if (!p || p.color !== me || p.type === 'p' || !attackers(at, f.square, other(me)).some((a) => a !== hit.to && !covers(was, a, f.square))) return null
  return { type: p.type, square: f.square, home: homeOf(line, hit, f.square, after, me) ?? f.square }
}

function homeOf(line: readonly Move[], hit: Move, sq: Square, after: Chess, me: 'w' | 'b'): Square | null {
  let at = sq
  for (let i = line.indexOf(hit); i >= 0; i--) if (line[i]!.color === me && line[i]!.to === at) at = line[i]!.from
  return after.get(at)?.color === me ? at : null
}
