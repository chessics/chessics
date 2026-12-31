import type { PieceSymbol } from 'chess.js'
import { countNoun } from '../count-noun'
import { WINNING_CP, type CourseMove } from '../course/course'
import { RECURRING_GAMES, chronological, moveNumber, type InstanceFacts } from '../diagnosis/finding'
import { firstPerGame, type ReportBlunders } from '../diagnosis/out-of-nowhere'
import { PIECE, type BoardFact } from './names'
import { reasonedFacts, type Reasons } from './reason-words'

export type HeadlineKind = 'hanging' | 'checkmate' | 'winning' | 'early' | 'one'

export interface ReportHeadline {
  kind: HeadlineKind
  slice: string
  text: string
  line: string | null
  gameIds: string[]
  where: string
}

export interface HeadlineCounts extends ReportBlunders {
  facts: ReadonlyMap<InstanceFacts, BoardFact>
  gameCount: number
  losses: number
}

type Taken = Exclude<BoardFact, { kind: 'mate' }>

export function kindsOf({ sudden, early, facts }: Pick<HeadlineCounts, 'sudden' | 'early' | 'facts'>) {
  const every = chronological([...sudden])
  const one = (test: (i: InstanceFacts) => boolean) => firstPerGame(every.filter(test))
  const taken = (i: InstanceFacts): Taken | null => {
    const f = facts.get(i)
    return f && f.kind !== 'mate' ? f : null
  }
  return {
    taken,
    first: firstPerGame(every),
    hanging: one((i) => taken(i) !== null),
    checkmate: one((i) => facts.get(i)?.kind === 'mate'),
    winning: one((i) => i.result === 'loss' && i.beforeCp !== null && i.beforeCp >= WINNING_CP),
    early: chronological([...early]),
    pieces: new Set(every.flatMap((i): PieceSymbol[] => { const f = taken(i); return f ? [f.piece] : [] })),
  }
}

export function drawnIn(first: readonly InstanceFacts[]): (i: InstanceFacts) => boolean {
  const ply = new Map(first.map((i) => [i.gameId, i.rootPly]))
  return (i) => i.rootPly <= (ply.get(i.gameId) ?? 0)
}

const a = (list: ReadonlySet<PieceSymbol>) => (list.size === 1 ? PIECE[Array.from(list)[0]!] : 'piece')

function allEnded(list: readonly InstanceFacts[]): string | null {
  const results = new Set(list.map((i) => i.result))
  const [result] = Array.from(results)
  if (results.size !== 1 || !result) return null
  const verb = result === 'win' ? 'won' : result === 'loss' ? 'lost' : 'drew'
  return list.length === 1 ? `You ${verb} that game.` : list.length === 2 ? `You ${verb} both.` : `You ${verb} all ${list.length}.`
}

function mostly(list: readonly InstanceFacts[], taken: (i: InstanceFacts) => Taken | null): string | null {
  const words: Record<Taken['kind'], string> = {
    moved: 'it was the piece you had just moved',
    lastmove: 'their last move had just attacked it',
    guard: 'you had just moved the piece guarding it',
    pin: 'the piece guarding it was pinned to your king',
  }
  for (const kind of ['moved', 'lastmove', 'guard', 'pin'] as const) {
    const n = list.filter((i) => taken(i)!.kind === kind).length
    if (list.length >= RECURRING_GAMES && n * 2 > list.length) return n === list.length ? `Every time, ${words[kind]}.` : `In ${n}, ${words[kind]}.`
  }
  return null
}

export function reportHeadline(input: HeadlineCounts): ReportHeadline | null {
  const { gameCount, losses } = input
  const k = kindsOf(input)
  if (k.first.length === 0) return null
  const drawn = drawnIn(k.first)
  const games = countNoun(gameCount, 'game')
  const few = gameCount <= 10
  const holds = (list: readonly InstanceFacts[], least: number) => list.length >= least && list.some(drawn)
  const make = (kind: HeadlineKind, list: readonly InstanceFacts[], text: string, line: string | null, where: string, slice: string = kind): ReportHeadline =>
    ({ kind, slice, text, line, gameIds: list.map((i) => i.gameId), where })

  const n = k.winning.length
  const winning = `In ${n === losses ? `all ${n} of your` : `${n} of your ${losses}`} losses, you went from winning to behind in one move.`
  const hang = `where you left a ${a(k.pieces)} hanging`
  const mate = 'where your opponent could force checkmate'

  const hanging = k.hanging.length >= k.checkmate.length
  const kind = hanging ? k.hanging : k.checkmate
  const named = (): ReportHeadline => {
    const cost = n >= RECURRING_GAMES && n > kind.length ? winning : null
    return hanging
      ? make('hanging', kind, `You left a ${a(k.pieces)} hanging in ${kind.length} of your ${games}.`, cost ?? mostly(kind, k.taken) ?? allEnded(kind), hang)
      : make('checkmate', kind, `Your opponent could force checkmate in ${kind.length} of your ${games}.`, cost ?? allEnded(kind), mate)
  }
  if (holds(kind, RECURRING_GAMES) && kind.length * 10 >= gameCount) return named()
  if (few && holds(kind, 2)) return named()

  if (holds(k.winning, few ? 2 : RECURRING_GAMES) && (n > kind.length || kind.length < RECURRING_GAMES)) {
    const also = k.hanging.length >= 2 ? `You also left a ${a(k.pieces)} hanging in ${k.hanging.length} of your ${games}.` : null
    return make('winning', k.winning, winning, also, 'where you were winning')
  }
  if (holds(k.early, RECURRING_GAMES) && k.early.length * 3 >= gameCount) {
    return make('early', k.early, `You blundered by move 10 in ${k.early.length} of your ${games}.`, allEnded(k.early), 'with a blunder by move 10')
  }
  if (holds(kind, RECURRING_GAMES)) return named()

  const newest = [...k.first].reverse()
  const pick = (test: (i: InstanceFacts) => boolean) => newest.find((i) => i.result === 'loss' && test(i)) ?? newest.find(test) ?? null
  const against = (i: InstanceFacts) => (i.opponent ? ` against ${i.opponent}` : '')
  const single = (i: InstanceFacts, slice: string, text: string) => make('one', [i], text, allEnded([i]), 'in the headline', slice)
  let i = pick((x) => k.taken(x) !== null)
  if (i) return single(i, 'hanging', `You left your ${PIECE[k.taken(i)!.piece]} hanging on move ${moveNumber(i.rootPly)}${against(i)}.`)
  i = pick((x) => input.facts.get(x)?.kind === 'mate')
  if (i) return single(i, 'checkmate', `Move ${moveNumber(i.rootPly)}${against(i)} let your opponent force checkmate.`)
  i = pick((x) => x.beforeCp !== null && x.beforeCp >= WINNING_CP)
  if (i) return single(i, 'sudden_blunder', `Move ${moveNumber(i.rootPly)}${against(i)} took you from winning to behind.`)
  i = pick(() => true)!
  return single(i, 'sudden_blunder', `Move ${moveNumber(i.rootPly)}${against(i)} put you behind.`)
}

export function headlineOf(blunders: ReportBlunders, moves: readonly CourseMove[] | null, gameCount: number, losses: number, reasons?: Reasons): ReportHeadline | null {
  return reportHeadline({ ...blunders, facts: reasonedFacts(blunders.sudden, moves, reasons).facts, gameCount, losses })
}

export const lossesIn = (games: readonly { result: string | null }[]) => games.filter((g) => g.result === 'loss').length

export function parseHeadline(raw: unknown): ReportHeadline | null | undefined {
  if (raw === null) return null
  const h = raw as Record<string, unknown> | undefined
  const ok = !!h && typeof h === 'object' &&
    ['hanging', 'checkmate', 'winning', 'early', 'one'].includes(h.kind as string) &&
    [h.slice, h.text, h.where].every((x) => typeof x === 'string') &&
    (h.line === null || typeof h.line === 'string') &&
    Array.isArray(h.gameIds) && h.gameIds.every((id) => typeof id === 'string')
  return ok ? (h as unknown as ReportHeadline) : undefined
}
