import { Chess, type PieceSymbol } from 'chess.js'
import { countNoun } from '../count-noun'
import { CHAPTERS, type ChapterKey, type CourseMove } from '../course/course'
import { MAX_BOARDS, RECURRING_GAMES, chronological, moveNumber, type EvidenceBoard, type InstanceFacts, type SourceRow } from '../diagnosis/finding'
import { EARLY_PLIES, SUDDEN_RULE, SUDDEN_TAG, firstPerGame } from '../diagnosis/out-of-nowhere'
import { drawnIn, kindsOf, reportHeadline, type ReportHeadline } from './headline'
import { WHY, reasonAt, reasonedFacts, whyOf, whySentence, type Reasons } from './reason-words'
import { LOW_CLOCK_MS, PIECE, boardCaption, leadClocks, rowsByPly, type BoardFact } from './names'

export interface Slice {
  id: string
  label: string
  n: number
  rule: string
  keys: string[]
  note: string | null
  link: { href: string; text: string } | null
}

export interface PlayedBoard extends EvidenceBoard {
  san: string
  after: string | null
  reply: { san: string; from: string; to: string; fen: string } | null
  answer?: { from: string; to: string } | null
  lost?: string | null
}

export interface BlunderReport {
  headline: ReportHeadline
  open: Slice & { status: string; sentence: string;  pattern: string | null }
  pieces: Slice[]
  how: Slice[]
  othersTitle: string
  others: Slice[]
  when: Slice[]
  all: Slice
  boards: Record<string, PlayedBoard>
  sources: Record<string, SourceRow>
}

export interface BlunderReportInput {
  sudden: readonly InstanceFacts[]
  early: readonly InstanceFacts[]
  losses: number
  gameCount: number
  moves: readonly CourseMove[] | null
  pgns?: ReadonlyMap<string, string | null | undefined>
  chapterLinks: boolean
  reasons?: Reasons
}

type Taken = Exclude<BoardFact, { kind: 'mate' }>
type Lead = { lead: InstanceFacts; fact: BoardFact | null }
const isTaken = (x: Lead): x is Lead & { fact: Taken } => x.fact !== null && x.fact.kind !== 'mate'
const keyOf = (i: InstanceFacts) => `${i.gameId}:${i.rootPly}`
const sourceGame = (key: string) => key.slice(0, key.lastIndexOf(':'))

const ONE_BOARD = 'Each game is counted once, and can be in more than one group.'
const TAKEN = 'Counted when your sudden blunder left a piece your opponent could win'
const TOOK = 'They took it, and the engine agrees they were right to.'
const MATE_HOW = 'Found by trying their moves on the board, not by an engine search.'

const HOW_TAKEN: { kind: Taken['kind']; label: string; all: string; rule: string; chapter: ChapterKey | null }[] = [
  { kind: 'lastmove', label: 'Left under attack', all: 'left under attack', rule: 'their move just before it had put that piece in danger', chapter: 'lastmove' },
  { kind: 'moved', label: 'Moved to an unsafe square', all: 'moved to an unsafe square', rule: 'that piece was the one you had just moved', chapter: 'moved' },
  { kind: 'guard', label: 'Left without its guard', all: 'left without their guard', rule: 'your move stopped guarding it', chapter: null },
  { kind: 'pin', label: 'Guarded by a pinned piece', all: 'guarded by a pinned piece', rule: 'the piece guarding it was pinned to your king', chapter: null },
]
const PIECES: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q']

export function playedOn(lead: InstanceFacts, rows: ReadonlyMap<string, CourseMove>): Pick<PlayedBoard, 'after' | 'reply'> {
  try {
    const game = new Chess(lead.fenBefore)
    game.move(lead.rootSan)
    const after = game.fen()
    const next = rows.get(`${lead.gameId}:${lead.rootPly + 1}`)
    if (!next || next.fen_before !== after) return { after, reply: null }
    try {
      const move = game.move(next.san)
      return { after, reply: { san: move.san, from: move.from, to: move.to, fen: game.fen() } }
    } catch {
      return { after, reply: null }
    }
  } catch {
    return { after: null, reply: null }
  }
}

const byCount = (a: Slice, b: Slice) => b.n - a.n

export function blunderReport(input: BlunderReportInput): BlunderReport | null {
  if (input.sudden.length === 0) return null
  const every = chronological([...input.sudden])
  const { facts, tookIt, why: whyAt } = reasonedFacts(every, input.moves, input.reasons)
  const counts = { sudden: every, early: [...input.early], facts, gameCount: input.gameCount, losses: input.losses }
  const headline = reportHeadline(counts)!
  const kinds = kindsOf(counts)
  const factAt = new Map(Array.from(facts, ([i, f]) => [keyOf(i), f]))
  const withFact = (list: readonly InstanceFacts[]): Lead[] => list.map((lead) => ({ lead, fact: factAt.get(keyOf(lead)) ?? null }))
  const clocks = leadClocks(kinds.first, input.pgns ?? new Map())
  const all = withFact(kinds.first)
  const drawn = drawnIn(kinds.first)
  const rows = rowsByPly(input.moves)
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

  const taken = withFact(kinds.hanging).filter(isTaken)
  const mates = withFact(kinds.checkmate)
  const why = input.reasons ? WHY.map((w) => slice(`why:${w.id}`, w.label, withFact(firstPerGame(every.filter((i) => { const r = whyAt(i); return r !== null && whyOf(r) === w.id }))), `Counted when ${w.rule}. Found from the engine’s best moves. ${ONE_BOARD}`)).filter((s) => s.n > 0) : []
  const explained = new Set([...[...taken, ...mates].map((x) => x.lead.gameId), ...why.flatMap((s) => s.keys.map(sourceGame))])
  const unexplained = all.filter((x) => !explained.has(x.lead.gameId))
  const HOW = input.reasons ? 'Taking it was the engine’s best move, or they took it and the engine agrees.' : TOOK
  const hanging = slice('hanging', 'Hanging pieces', taken, `${TAKEN}. ${HOW} ${ONE_BOARD}`)
  const checkmate = slice('checkmate', 'Allowed checkmate', mates, `Counted when your sudden blunder left them a checkmate in one move, or a check after which every reply allows checkmate in one. ${MATE_HOW} ${ONE_BOARD}`, { chapter: 'mate' })
  const unknown = slice('unknown', 'No clear reason found', unexplained, input.reasons ? `Counted when none of the other names fit any sudden blunder in the game. ${ONE_BOARD}` : `Counted when the board checks found no piece your opponent rightly took and no checkmate in one or two moves. ${ONE_BOARD}`)
  const everything = slice(SUDDEN_TAG, 'Sudden blunders', all, SUDDEN_RULE)
  const winning = slice('winning', 'From winning to behind', withFact(kinds.winning), `Counted in the games you lost, when the engine had you winning just before a sudden blunder. ${ONE_BOARD}`)
  const opening = slice('early', 'In the first 10 moves', withFact(kinds.early), `Counted when one of your first 10 moves was a blunder. ${ONE_BOARD}`)

  const idea = [hanging, checkmate].find((s) => s.id === headline.slice) ?? null
  const ideaLeads = idea === hanging ? taken : idea === checkmate ? mates : []

  const onePiece = idea === hanging && new Set(taken.map((x) => x.fact.piece)).size === 1 ? taken[0]!.fact.piece : null
  const oneHow = idea === hanging && new Set(taken.map((x) => x.fact.kind)).size === 1 ? HOW_TAKEN.find((h) => h.kind === taken[0]!.fact.kind)! : null
  const inIdea = new Set(ideaLeads.map((x) => x.lead.gameId))
  const rest = all.filter((x) => !inIdea.has(x.lead.gameId))
  const allEarly = idea !== null && idea.n >= RECURRING_GAMES && ideaLeads.every(early) && (rest.length === 0 || rest.some((x) => !early(x)))
  const what = [onePiece && `${PIECE[onePiece]}s`, oneHow?.all].filter(Boolean).join(' ')
  const pattern = !idea || idea.n < RECURRING_GAMES || (!what && !allEarly) ? null : what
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
        sentence: idea === hanging ? 'You left a piece where your opponent could take it.' : input.reasons ? 'Your opponent could force checkmate.' : 'Your opponent could checkmate you in one or two moves.',
        pattern,
      }
    : headline.slice === winning.id
      ? { ...winning, status: `${winning.n} of ${input.losses === 1 ? '1 loss' : `${input.losses} losses`}`, sentence: 'You were winning before the move, and worse after it.', pattern: null }
      : headline.slice === opening.id
        ? { ...opening, label: 'Early blunders', status: status(opening.n), sentence: 'You blundered in your first 10 moves.', pattern: null }
        : { ...everything, status: status(everything.n), sentence: 'You were about equal or better before the move, and worse after it.', pattern: null }
  if (headline.kind === 'one') open.keys = [...open.keys].sort((a, b) => Number(sourceGame(b) === headline.gameIds[0]) - Number(sourceGame(a) === headline.gameIds[0]))

  const others = [hanging, checkmate, ...why].filter((s) => s !== idea && s.n > 0).sort(byCount)
  if (unknown.n > 0 && (idea || others.length > 0)) others.push(unknown)

  const mix = (list: readonly Lead[]) => {
    const n = idea ? list.filter((x) => x.fact !== null && (x.fact.kind === 'mate') === (idea === checkmate)).length : 0
    if (!idea || n === 0 || n === list.length) return null
    return idea === hanging ? (n === 1 ? '1 of these was a hanging piece.' : `${n} of these were hanging pieces.`) : `${n} of these allowed checkmate.`
  }
  const late = all.filter((x) => (clocks.get(x.lead.gameId) ?? Infinity) < LOW_CLOCK_MS)
  const when = [
    { ...opening, note: mix(withFact(kinds.early)) },
    { ...winning, label: 'While you were winning, in games you lost', note: mix(withFact(kinds.winning)) },
    slice('clock', 'With under 30 seconds left', late, `Counted when your clock showed under 30 seconds before the game's first sudden blunder, in games that start with 3 minutes or more. ${ONE_BOARD}`, { note: mix(late) }),
  ]
    .filter((s) => s.n >= RECURRING_GAMES && s.id !== open.id && !(s.id === 'early' && allEarly && s.n === idea!.n))
    .sort(byCount)
  const said = (i: InstanceFacts) => { const r = whyAt(i); return r ? whySentence(r) : '' }
  const pointed = (i: InstanceFacts): Pick<PlayedBoard, 'answer' | 'lost'> => {
    const r = reasonAt(input.reasons, i)
    if (!r || r.kind === 'none' || tookIt.has(i)) return {}
    const to = r.by ?? (r.kind === 'threat' ? r.reply : r.taker && r.square ? { from: r.taker.from, to: r.square } : null)
    return { ...(to ? { answer: { from: to.from, to: to.to } } : {}), ...(r.square && r.kind !== 'free' ? { lost: r.square } : {}) }
  }
  const shown = Array.from(new Map([...every, ...input.early].map((i) => [keyOf(i), i])).values())

  return {
    headline,
    open,
    pieces,
    how,
    othersTitle: idea ? 'Other blunders' : 'What happened',
    others,
    when,
    all: everything,
    boards: Object.fromEntries(shown.flatMap((i): [string, PlayedBoard][] => i.from === null || i.to === null || !drawn(i) ? [] : [[keyOf(i), {
      key: keyOf(i),
      label: `Move ${moveNumber(i.rootPly)}: ${i.rootSan}`,
      caption: boardCaption(i, factAt.get(keyOf(i)) ?? null, said(i)),
      fen: i.fenBefore,
      orientation: i.userColor,
      from: i.from,
      to: i.to,
      san: i.rootSan,
      ...playedOn(i, rows),
      ...pointed(i),
    }]])),
    sources: Object.fromEntries(shown.map((i): [string, SourceRow] => [keyOf(i), {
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

const STANDING = 4

export function foldOthers(others: readonly Slice[]): { shown: Slice[]; folded: Slice[] } {
  const small = (s: Slice, i: number) => s.n < RECURRING_GAMES && i >= STANDING
  const folded = others.filter(small)
  return folded.length > 1 ? { shown: others.filter((s, i) => !small(s, i)), folded } : { shown: [...others], folded: [] }
}

export function sliceEvidence(report: BlunderReport, slice: Pick<Slice, 'keys'>): { boards: PlayedBoard[]; sources: SourceRow[] } {
  return {
    boards: slice.keys.flatMap((k) => report.boards[k] ?? []).slice(0, MAX_BOARDS),
    sources: slice.keys.flatMap((k) => report.sources[k] ?? []),
  }
}

export function sliceById(report: BlunderReport, id: string | null | undefined): Slice {
  const list = [report.open, ...report.pieces, ...report.how, ...report.others, ...report.when, report.all]
  return list.find((s) => s.id === id) ?? report.open
}
