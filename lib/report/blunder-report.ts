import type { PieceSymbol } from 'chess.js'
import { countNoun } from '../count-noun'
import { CHAPTERS, WINNING_CP, type ChapterKey, type CourseMove } from '../course/course'
import { MAX_BOARDS, RECURRING_GAMES, chronological, moveNumber, type EvidenceBoard, type InstanceFacts, type SourceRow } from '../diagnosis/finding'
import { SUDDEN_RULE, SUDDEN_TAG } from '../diagnosis/out-of-nowhere'
import { LOW_CLOCK_MS, PIECE, boardCaption, leadClocks, leadFacts, type BoardFact } from './names'

export interface Slice {
  id: string
  label: string
  n: number
  rule: string
  keys: string[]
  note: string | null
  link: { href: string; text: string } | null
}

export interface BlunderReport {
  open: Slice & { status: string; sentence: string;  pattern: string | null }
  pieces: Slice[]
  how: Slice[]
  othersTitle: string
  others: Slice[]
  when: Slice[]
  all: Slice
  boards: Record<string, EvidenceBoard>
  sources: Record<string, SourceRow>
}

export interface BlunderReportInput {
  sudden: readonly InstanceFacts[]
  gameCount: number
  moves: readonly CourseMove[] | null
  pgns?: ReadonlyMap<string, string | null | undefined>
  chapterLinks: boolean
}

export const EARLY_PLIES = 20

type Taken = Exclude<BoardFact, { kind: 'mate' }>
type Lead = { lead: InstanceFacts; fact: BoardFact | null }
const isTaken = (x: Lead): x is Lead & { fact: Taken } => x.fact !== null && x.fact.kind !== 'mate'
const isMate = (x: Lead) => x.fact?.kind === 'mate'
const keyOf = (i: InstanceFacts) => `${i.gameId}:${i.rootPly}`

const ONE_BOARD = 'One board per game: its first sudden blunder.'
const TAKEN = 'Counted when your sudden blunder left a piece where taking it wins them material'
const HOW = 'Worked out from the captures on that square and what taking there would leave open elsewhere, and counted only when they took it and the engine agrees they were right to.'
const MATE_HOW = 'Found by trying their moves on the board, not by an engine search.'

const HOW_TAKEN: { kind: Taken['kind']; label: string; all: string; rule: string; chapter: ChapterKey | null }[] = [
  { kind: 'lastmove', label: 'Left under attack', all: 'left under attack', rule: 'their move just before it had put that piece in danger', chapter: 'lastmove' },
  { kind: 'moved', label: 'Moved to an unsafe square', all: 'moved to an unsafe square', rule: 'that piece was the one you had just moved', chapter: 'moved' },
  { kind: 'guard', label: 'Left without its guard', all: 'left without their guard', rule: 'the piece you moved was guarding it', chapter: null },
]
const PIECES: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q']

const byCount = (a: Slice, b: Slice) => b.n - a.n

export function blunderReport(input: BlunderReportInput): BlunderReport | null {
  if (input.sudden.length === 0) return null
  const leads = chronological([...input.sudden])
  const facts = leadFacts(leads, input.moves)
  const clocks = leadClocks(leads, input.pgns ?? new Map())
  const all: Lead[] = leads.map((lead) => ({ lead, fact: facts.get(lead) ?? null }))
  const early = (x: Lead) => x.lead.rootPly <= EARLY_PLIES

  const slice = (id: string, label: string, list: readonly Lead[], rule: string, extra: { note?: string | null; chapter?: ChapterKey | null } = {}): Slice => {
    const chapter = input.chapterLinks && extra.chapter ? CHAPTERS.find((c) => c.key === extra.chapter) : undefined
    return {
      id,
      label,
      n: list.length,
      rule,
      keys: list.map((x) => keyOf(x.lead)),
      note: extra.note ?? null,
      link: chapter ? { href: `/course/${chapter.slug}`, text: 'Practice it in its chapter' } : null,
    }
  }
  const status = (n: number) => `${n} of ${countNoun(input.gameCount, 'game')}`

  const taken = all.filter(isTaken)
  const mates = all.filter(isMate)
  const unexplained = all.filter((x) => x.fact === null)
  const hanging = slice('hanging', 'Hanging pieces', taken, `${TAKEN}. ${HOW} ${ONE_BOARD}`)
  const checkmate = slice('checkmate', 'Allowed checkmate', mates, `Counted when your sudden blunder left them a checkmate in one move, or a check after which every reply allows checkmate in one. ${MATE_HOW} ${ONE_BOARD}`, { chapter: 'mate' })
  const unknown = slice('unknown', 'No clear reason found', unexplained, `Counted when the board checks found no piece your opponent rightly took and no checkmate in one or two moves. ${ONE_BOARD}`)
  const everything = slice(SUDDEN_TAG, 'Sudden blunders', all, SUDDEN_RULE)

  const idea = [hanging, checkmate].filter((s) => s.n >= RECURRING_GAMES).sort(byCount)[0] ?? null
  const ideaLeads = idea === hanging ? taken : idea === checkmate ? mates : []

  const onePiece = idea === hanging && new Set(taken.map((x) => x.fact.piece)).size === 1 ? taken[0]!.fact.piece : null
  const oneHow = idea === hanging && new Set(taken.map((x) => x.fact.kind)).size === 1 ? HOW_TAKEN.find((h) => h.kind === taken[0]!.fact.kind)! : null
  const rest = all.filter((x) => !ideaLeads.includes(x))
  const allEarly = idea !== null && ideaLeads.every(early) && (rest.length === 0 || rest.some((x) => !early(x)))
  const what = [onePiece && `${PIECE[onePiece]}s`, oneHow?.all].filter(Boolean).join(' ')
  const pattern = !idea || (!what && !allEarly) ? null : what
    ? `All ${idea.n} were ${what}${allEarly ? ', in the first 10 moves' : ''}.`
    : `All ${idea.n} were in the first 10 moves.`

  const pieces = idea !== hanging || onePiece ? [] : PIECES.flatMap((p) => {
    const list = taken.filter((x) => x.fact.piece === p)
    return list.length > 0 ? [slice(`piece:${p}`, countNoun(list.length, PIECE[p]), list, `${TAKEN}, and that piece was a ${PIECE[p]}. ${HOW} ${ONE_BOARD}`)] : []
  }).sort(byCount)

  const mateIn = (one: boolean) => mates.filter((x) => (x.fact as { reply: string }).reply.endsWith('#') === one)
  const ways: Slice[] = idea === hanging
    ? HOW_TAKEN.map((h) => slice(`how:${h.kind}`, h.label, taken.filter((x) => x.fact.kind === h.kind), `${TAKEN}, and ${h.rule}. ${HOW} ${ONE_BOARD}`, { chapter: h.chapter }))
    : idea === checkmate
      ? [
          slice('how:1', 'In one move', mateIn(true), `Counted when your sudden blunder left them a checkmate in one move. ${MATE_HOW} ${ONE_BOARD}`),
          slice('how:2', 'In two moves', mateIn(false), `Counted when your sudden blunder left them a check after which every reply allows checkmate in one. ${MATE_HOW} ${ONE_BOARD}`),
        ]
      : []
  const found = ways.filter((s) => s.n > 0).sort(byCount)
  const how = found.length > 1 && found[0]!.n >= RECURRING_GAMES ? found : []

  const open: BlunderReport['open'] = idea
    ? {
        ...idea,
        link: idea.link ?? (oneHow ? ways.find((s) => s.n > 0)!.link : null),
        status: status(idea.n),
        sentence: idea === hanging ? 'You left a piece where your opponent could take it.' : 'Your opponent could checkmate you in one or two moves.',
        pattern,
      }
    : { ...everything, status: status(everything.n), sentence: 'You were about equal or better before the move, and worse after it.', pattern: null }

  const others = [hanging, checkmate].filter((s) => s !== idea && s.n > 0).sort(byCount)
  if (unknown.n > 0 && (idea || others.length > 0)) others.push(unknown)

  const mix = (list: readonly Lead[]) => {
    const n = idea ? list.filter((x) => ideaLeads.includes(x)).length : 0
    if (!idea || n === 0 || n === list.length) return null
    return idea === hanging ? (n === 1 ? '1 of these was a hanging piece.' : `${n} of these were hanging pieces.`) : `${n} of these allowed checkmate.`
  }
  const moment = (id: string, label: string, test: (x: Lead) => boolean, rule: string) => {
    const list = all.filter(test)
    return slice(`when:${id}`, label, list, `${rule} ${ONE_BOARD}`, { note: mix(list) })
  }
  const when = [
    moment('early', 'In the first 10 moves', early, 'Counted when your sudden blunder was one of your first 10 moves.'),
    moment('winning', 'While you were winning', (x) => x.lead.beforeCp !== null && x.lead.beforeCp >= WINNING_CP, 'Counted when the engine had you winning just before your sudden blunder.'),
    moment('clock', 'With under 30 seconds left', (x) => (clocks.get(x.lead.gameId) ?? Infinity) < LOW_CLOCK_MS, 'Counted when your clock showed under 30 seconds before your sudden blunder, in games that start with 3 minutes or more.'),
  ]
    .filter((s) => s.n >= RECURRING_GAMES && !(s.id === 'when:early' && allEarly && s.n === idea!.n))
    .sort(byCount)

  return {
    open,
    pieces,
    how,
    othersTitle: idea ? 'Other blunders' : 'What happened',
    others,
    when,
    all: everything,
    boards: Object.fromEntries(leads.flatMap((i): [string, EvidenceBoard][] => i.from === null || i.to === null ? [] : [[keyOf(i), {
      key: keyOf(i),
      label: `Move ${moveNumber(i.rootPly)}: ${i.rootSan}`,
      caption: boardCaption(i, facts.get(i) ?? null),
      fen: i.fenBefore,
      orientation: i.userColor,
      from: i.from,
      to: i.to,
    }]])),
    sources: Object.fromEntries(leads.map((i): [string, SourceRow] => [keyOf(i), {
      key: keyOf(i),
      gameId: i.gameId,
      rootPly: i.rootPly,
      playedAt: i.playedAt,
      opponent: i.opponent,
      moveNumber: moveNumber(i.rootPly),
      result: i.result,
      counted: false,
    }])),
  }
}

export function sliceEvidence(report: BlunderReport, slice: Pick<Slice, 'keys'>): { boards: EvidenceBoard[]; sources: SourceRow[] } {
  return {
    boards: slice.keys.flatMap((k) => report.boards[k] ?? []).slice(0, MAX_BOARDS),
    sources: slice.keys.flatMap((k) => report.sources[k] ?? []),
  }
}

export function sliceById(report: BlunderReport, id: string | null | undefined): Slice {
  const list = [report.open, ...report.pieces, ...report.how, ...report.others, ...report.when, report.all]
  return list.find((s) => s.id === id) ?? report.open
}
