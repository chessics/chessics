import { Chess } from 'chess.js'
import type { Color, MoveClassification, Result } from '@/lib/supabase/types'
import { pgnHeader } from '@/lib/clock'
import { toUserEval } from '@/lib/chains/stands-alone'
import { atLeastAboutEqual, isMateStanding, standing, standingClause, THEY_HAVE_MATE, YOU_HAVE_MATE } from '@/lib/training/reveal'
import { costFact, followEnd, materialFact, pieceWon, takes, type Fact, type FactMove } from './board-fact'
import { hadMateInOne } from './board-grade'
import { betterLine, type BetterLine } from './better-line'
import { DECIDED_CP, isFault, isSerious, STUDY_INACCURACY } from './grades'
import type { Slide } from './slide'
import type { KeyMoment } from './key-moment'
import { gameEndSentence } from './walk'
import { reviewStanding } from './words'
import { winChance } from './win-chance'

export interface StudyMove extends FactMove {
  eval_before: number | null
  eval_after: number | null
  classification: MoveClassification | null
  miss?: boolean
}

export const MOST_MOMENTS = 5
const MOST_GOOD = 2
const KEPT_DROP = 2
const CLEARLY_WORSE = -150
const A_BIT = 50

export const isOwn = (ply: number, color: Color | null) => color !== null && ply % 2 === (color === 'white' ? 1 : 0)
export const moveLabel = (ply: number, san: string) => `${Math.ceil(ply / 2)}${ply % 2 ? '. ' : '…'}${san}`

interface Read { move: StudyMove; before: number; after: number; drop: number }

function read(move: StudyMove | undefined, color: Color | null): Read | null {
  if (!move || !color || move.eval_before === null || move.eval_after === null) return null
  if (!Number.isFinite(move.eval_before) || !Number.isFinite(move.eval_after)) return null
  const before = toUserEval(move.eval_before, color)
  const after = toUserEval(move.eval_after, color)
  const loss = winChance(before) - winChance(after)
  return { move, before, after, drop: isOwn(move.ply_number, color) ? loss : -loss }
}

function reads(moves: readonly StudyMove[], color: Color | null): Read[] | null {
  const all = moves.map(m => read(m, color))
  return all.every((r, i) => r && r.move.ply_number === i + 1) ? all as Read[] : null
}

export function turningPly(moves: readonly StudyMove[], color: Color | null): number | null {
  const all = reads(moves, color)
  if (!all) return null
  let i = all.length - 1
  while (i >= 0 && !atLeastAboutEqual(all[i].after)) i--
  const turn = all[i + 1]
  return turn && atLeastAboutEqual(turn.before) && isSerious(turn.move.classification) ? turn.move.ply_number : null
}

function chanceTaken(reply: Read | null, theirs: Read | null): boolean {
  return !!reply && !!theirs && isSerious(theirs.move.classification)
    && reply.drop < KEPT_DROP && atLeastAboutEqual(reply.after)
}

function chanceMissed(reply: Read | null, theirs: Read | null): boolean {
  return !!reply && !!theirs && !atLeastAboutEqual(theirs.before) && atLeastAboutEqual(theirs.after)
    && !atLeastAboutEqual(reply.after) && isFault(theirs.move.classification) && isSerious(reply.move.classification)
}

export function keyPlies(moves: readonly StudyMove[], color: Color | null, moment: KeyMoment | null = null, slides: readonly Slide[] = []): number[] {
  if (!color) return []
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  const of = (ply: number) => read(byPly.get(ply), color)
  const own = moves.filter(m => isOwn(m.ply_number, color)).map(m => of(m.ply_number)).filter((r): r is Read => r !== null)
  const faults = own.filter(r => isSerious(r.move.classification) || r.move.miss).sort((a, b) => b.drop - a.drop || a.move.ply_number - b.move.ply_number)
  const good = own
    .filter(r => chanceTaken(r, of(r.move.ply_number - 1)))
    .sort((a, b) => of(b.move.ply_number - 1)!.drop - of(a.move.ply_number - 1)!.drop)

  const picked = new Set<number>()
  const add = (ply: number | null | undefined) => {
    if (ply != null && byPly.has(ply) && picked.size < MOST_MOMENTS) picked.add(ply)
  }
  add(turningPly(moves, color))
  add(slides[0]?.root)
  if (moment?.kind === 'won') add(moment.ply)
  if (moment?.kind === 'decided') { add(moment.ply); add(moment.terminal?.ply) }
  good.slice(0, 1).forEach(r => add(r.move.ply_number))
  faults.forEach(r => add(r.move.ply_number))
  good.slice(1, MOST_GOOD).forEach(r => add(r.move.ply_number))
  return Array.from(picked).sort((a, b) => a - b)
}

export type StudyGrade = MoveClassification | 'miss'
export const gradeOf = (m: StudyMove): StudyGrade | null => m.miss ? 'miss' : m.classification

export type MarkKind = StudyGrade | 'chance' | 'lead'

export interface Reading {
  ply: number
  san: string
  own: boolean
  kind: MarkKind | null
  label: string
  sentence: string | null
  slide?: { role: 'root' | 'end'; other: number }
}

const GRADE: Record<StudyGrade, string> = {
  miss: 'Miss',
  brilliant: 'Brilliant', excellent: 'Excellent', good: 'Good', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder',
}
const A_GRADE: Partial<Record<StudyGrade, string>> = { miss: 'a miss', inaccuracy: 'an inaccuracy', mistake: 'a mistake', blunder: 'a blunder' }

function changeSentence(r: Read, own: boolean, fact: Fact | null, then: string | null): string {
  const before = standing(r.before)
  const after = Math.abs(r.drop) < KEPT_DROP && !isMateStanding(before) ? before : standing(r.after)
  const moved = before !== after && !isMateStanding(before) && !isMateStanding(after) ? `went from ${before} to ${after}` : null
  if (fact && fact.when !== 'at once' && after === THEY_HAVE_MATE && before !== after) return 'This let them force mate.'
  if (fact?.when === 'later') return `${cap(fact.clause)}${then ? ` and were ${then}` : ''}.`
  if (fact?.when === 'at once') return `${fact.clause}, and ${moved ? `you ${moved}` : standingClause(after, 'past')}.`
  if (fact && moved) return `You ${moved}, and ${fact.clause}.`
  if (before === after) {
    if (isMateStanding(after)) return `${after === YOU_HAVE_MATE ? 'You' : 'They'} still had a forced mate.`
    const gave = isFault(r.move.classification)
    if (!own && gave) return after === 'about equal' ? 'It stayed about equal, though their move gave you a little.'
      : r.after > 0 ? `Their move gave you more, and you stayed ${after}.` : `Their move gave you a little back, but you were still ${after}.`
    if (after === 'about equal') return gave ? 'It stayed about equal, but this gave a little away.' : 'It stayed about equal.'
    if (r.after > 0) return gave ? `You stayed ${after}, but gave some of it back.` : `You stayed ${after}.`
    return gave ? `You were already ${after}, and this lost more.` : `You were already ${after}.`
  }
  const blamed = isFault(r.move.classification)
  if (after === YOU_HAVE_MATE) return r.before >= DECIDED_CP && !blamed ? 'After this you had a forced mate.' : 'This gave you a forced mate.'
  if (after === THEY_HAVE_MATE) return r.before <= -DECIDED_CP && !blamed ? 'After this they had a forced mate.' : 'This let them force mate.'
  if (before === YOU_HAVE_MATE && Math.abs(r.drop) < KEPT_DROP) return `You stayed ${after}.`
  if (before === YOU_HAVE_MATE) return `You had a forced mate, and after this ${standingClause(after, 'past')}.`
  if (before === THEY_HAVE_MATE) return `They had a forced mate, and after this ${standingClause(after, 'past')}.`
  return `You went from ${before} to ${after}.`
}
const cap = (text: string) => text[0].toUpperCase() + text.slice(1)

function missSentence(r: Read, theirs: Read | null): string | null {
  if (hadMateInOne(r.move)) return 'You had mate in one.'
  if (!theirs || !isSerious(theirs.move.classification)) return null
  const had = standing(r.before)
  if (had === YOU_HAVE_MATE) return `${theirs.move.san} gave you a forced mate, and this let it go.`
  if (!atLeastAboutEqual(r.before) || had === 'about equal') return `${theirs.move.san} gave you a way back, and this let it go.`
  return `${theirs.move.san} left you ${had}, and this let ${standing(r.after) === had || r.after >= A_BIT ? 'some of it' : 'it'} go.`
}

function deadDraw(fen: string): 'stalemate' | 'material' | null {
  try {
    const board = new Chess(fen)
    return board.isStalemate() ? 'stalemate' : board.isInsufficientMaterial() ? 'material' : null
  } catch {
    return null
  }
}

function answerable(moves: readonly StudyMove[], r: Read, color: Color): number {
  const from = r.move.ply_number
  const end = followEnd(moves, from)
  for (let ply = from + 1; ply <= end; ply++) {
    const next = read(moves.find(m => m.ply_number === ply), color)
    if (!next || (isOwn(ply, color) && isFault(next.move.classification))) return ply - 1
    if (winChance(next.after) > winChance(r.before) - STUDY_INACCURACY) return ply - 1
  }
  return end
}

export function readMove(moves: readonly StudyMove[], ply: number, color: Color | null, moment: KeyMoment | null = null,
  slides: readonly Slide[] = []): Reading | null {
  const reading = readPlain(moves, ply, color, moment)
  const slide = slides.find(s => s.root === ply || s.end === ply)
  if (!reading || !slide || !reading.kind || !reading.own) return reading
  if (slide.root === ply) {
    const root = read(moves.find(m => m.ply_number === slide.root), color)
    const end = read(moves.find(m => m.ply_number === slide.end), color)
    const endMove = moves.find(m => m.ply_number === slide.end)
    if (!root || !end || !endMove) return reading
    return { ...reading, label: `${reading.label} · started a slide`, slide: { role: 'root', other: slide.end },
      sentence: reviewStanding(`This started a slide: ${standing(root.before)} before it, ${standing(end.after)} after ${moveLabel(slide.end, endMove.san)}.`) }
  }
  return { ...reading, label: `${reading.label} · ended the slide`, slide: { role: 'end', other: slide.root } }
}

function readPlain(moves: readonly StudyMove[], ply: number, color: Color | null, moment: KeyMoment | null): Reading | null {
  const move = moves.find(m => m.ply_number === ply)
  if (!move) return null
  const own = isOwn(ply, color)
  const r = read(move, color)
  const theirs = read(moves.find(m => m.ply_number === ply - 1), color)
  const kind = gradeOf(move)
  const base: Reading = { ply, san: move.san, own, kind, label: kind ? GRADE[kind] : '', sentence: null }
  if (move.san.endsWith('#')) return { ...base, label: 'Checkmate', sentence: own ? 'You mated them.' : 'They mated you.' }
  const drawn = move === moves[moves.length - 1] ? deadDraw(move.fen_after) : null
  if (drawn) return { ...base, sentence: drawn === 'stalemate' ? `${own ? 'You stalemated them' : 'They stalemated you'}, and the game was drawn.` : 'Neither side had enough left to mate, and the game was drawn.' }
  if (!r) return base
  if (moment?.kind === 'won' && moment.ply === ply) {
    const won = materialFact(moves, ply, color!, 'won')?.clause
    return { ...base, kind: 'lead', label: 'Where you took the lead', sentence: own ? `You took the lead here, and ${won ?? 'kept it'}.`
      : `Their ${move.san} ${atLeastAboutEqual(r.before) ? 'gave you the lead' : 'let you back in'}, and ${won ?? 'you stayed ahead'}.` }
  }
  if (own && moment?.kind === 'decided' && moment.ply === ply && moment.terminal) {
    return { ...base, sentence: `The slide that ended with ${moveLabel(moment.terminal.ply, moment.terminal.san)} started here.` }
  }
  const fact = own && isFault(r.move.classification) ? costFact(moves, ply, color!, answerable(moves, r, color!)) : null
  if (own && chanceMissed(r, theirs)) {
    return { ...base, sentence: `${theirs!.move.san} let you back in, ${fact && fact.when !== 'also' ? `but ${fact.clause}` : 'and this gave it away'}.` }
  }
  if (own && move.miss) return { ...base, sentence: reviewStanding(missSentence(r, theirs) ?? changeSentence(r, own, null, null)) }
  const theirGrade = theirs && gradeOf(theirs.move)
  const slip = theirGrade && A_GRADE[theirGrade]
  if (own && slip && chanceTaken(r, theirs)) {
    const now = standing(r.after)
    const won = pieceWon(moves, ply, color!)
    const end = followEnd(moves, ply)
    const next = moves.find(m => m.ply_number > ply && m.ply_number <= end && isSerious(m.classification))
    const later = materialFact(moves, ply, color!, 'won', next ? next.ply_number - 1 : end)?.clause
    const then = isMateStanding(now) ? 'you found the mate it allowed'
      : won ? `you won a ${won}`
      : later ? later
      : now === standing(r.before) ? `this kept you ${now}` : `after this you were ${now}`
    return { ...base, kind: 'chance', label: 'Chance taken', sentence: reviewStanding(`${theirs!.move.san} was ${slip}, and ${then}.`) }
  }
  if (fact?.clause.endsWith(' was checkmate')) return { ...base, sentence: `This allowed ${fact.clause.replace(' was', ',')}.` }
  const then = fact?.ply ? read(moves.find(m => m.ply_number === fact.ply), color)?.after : undefined
  const worse = then !== undefined && !atLeastAboutEqual(then) && !isMateStanding(standing(then)) ? standing(then) : null
  return { ...base, sentence: reviewStanding(changeSentence(r, own, fact, worse)) }
}

export function betterSentence(moves: readonly StudyMove[], ply: number, color: Color | null, san: string, same = false, why: string | null = null): string | null {
  const r = read(moves.find(m => m.ply_number === ply), color)
  if (!r) return null
  if (why) return `Better was ${san}, ${why}.`
  if (san.endsWith('#')) return `Better was ${san}, which is mate.`
  const what = takes(r.move.fen_before, san)
  const kept = standing(r.before)
  const still = same && kept !== standing(r.after) ? `: ${reviewStanding(standingClause(kept, 'would')).replace("you'd", 'you’d still')}` : ''
  return `Better was ${san}${what ? `, ${what}` : ''}${still}.`
}

export function betterLineOf(moves: readonly StudyMove[], ply: number, color: Color | null, line: readonly string[] | undefined): BetterLine | null {
  const r = read(moves.find(m => m.ply_number === ply), color)
  if (!r || !color || !line) return null
  return betterLine(moves, ply, color, line, { end: answerable(moves, r, color), mated: standing(r.before) !== THEY_HAVE_MATE && standing(r.after) === THEY_HAVE_MATE })
}

export interface Verdict { text: string; name: string | null; ply: number | null }

const A_START = 16

function heldUntil(moves: readonly StudyMove[], color: Color, ply: number): 'were level or better' | 'kept it close' | null {
  if (ply <= A_START) return null
  const all = reads(moves.filter(m => m.ply_number < ply), color)
  if (!all || all.some(r => isOwn(r.move.ply_number, color) && isSerious(r.move.classification))) return null
  if (all.every(r => atLeastAboutEqual(r.after))) return 'were level or better'
  return all.every(r => r.after > CLEARLY_WORSE) ? 'kept it close' : null
}

export function verdict(input: {
  moves: readonly StudyMove[]
  color: Color | null
  result: Result | null
  pgn: string | null
  moment: KeyMoment | null
}): Verdict | null {
  const { moves, color, result, pgn, moment } = input
  const plain = (text: string | null): Verdict | null => text === null ? null : { text, name: null, ply: null }
  if (!color) return plain(gameEndSentence(result, pgn))
  const last = read(moves[moves.length - 1], color)
  const about = (ply: number, say: (name: string) => string, name = moveLabel(ply, moves.find(x => x.ply_number === ply)!.san)): Verdict =>
    ({ text: reviewStanding(say(name)), name, ply })
  if (result === 'win') {
    if (moment?.kind === 'won') return about(moment.ply, name => `You were ahead for good from ${name}.`, `move ${moment.moveNumber}`)
  } else {
    if (result === 'loss' && last && atLeastAboutEqual(last.after) && howItEnded(result, pgn, null) === 'Lost on time') {
      return plain(reviewStanding(`Your clock ran out while ${standingClause(standing(last.after), 'past')}.`))
    }
    const turn = result === 'loss' ? turningPly(moves, color) : null
    if (turn !== null) {
      const held = heldUntil(moves, color, turn)
      return about(turn, name => held ? `You ${held} until ${name}.` : `After ${name} you were never level again.`)
    }
  }
  const worst = (miss: boolean) => moves.filter(m => isOwn(m.ply_number, color) && !!m.miss === miss).map(m => read(m, color))
    .reduce<Read | null>((most, r) => r && isSerious(r.move.classification) && (!most || r.drop > most.drop) ? r : most, null)
  const costly = worst(false)
  const missed = costly ? null : worst(true)
  if (missed) return about(missed.move.ply_number, name => `Your best chance went by at ${name}.`)
  if (costly) {
    const held = result !== 'win' && heldUntil(moves, color, costly.move.ply_number)
    if (held) return about(costly.move.ply_number, name => `You ${held} until ${name}.`)
    const before = standing(costly.before)
    const after = standing(costly.after)
    return about(costly.move.ply_number, name => before === after || isMateStanding(before) || isMateStanding(after)
      ? `${name} cost you the most.` : `${name} cost you the most: ${before} before it, ${after} after.`)
  }
  return plain(gameEndSentence(result, pgn))
}

export function howItEnded(result: Result | null, pgn: string | null, lastSan: string | null): string | null {
  const word = result === 'win' ? 'Won' : result === 'loss' ? 'Lost' : result === 'draw' ? 'Drawn' : null
  if (!word) return null
  const how = (pgn && pgnHeader(pgn, 'Termination')) ?? ''
  if (result === 'draw') {
    const by = how.match(/\bby (repetition|agreement|stalemate|insufficient material|50-move rule)\b/i)
    return by ? `Drawn by ${by[1].toLowerCase()}` : word
  }
  if (/\b(?:on time|time forfeit|timeout)\b/i.test(how)) return `${word} on time`
  if (/\bcheckmate\b/i.test(how) || lastSan?.endsWith('#')) return `${word} by checkmate`
  return /\bresignation\b/i.test(how) ? `${word} by resignation` : word
}

export interface MoveMark { kind: MarkKind; stop: boolean; theirs: boolean; word: string; thread?: boolean }

export function moveMarks(moves: readonly StudyMove[], color: Color | null, moment: KeyMoment | null = null, slides: readonly Slide[] = []): Map<number, MoveMark> {
  const out = new Map<number, MoveMark>()
  for (const m of moves) {
    const reading = readMove(moves, m.ply_number, color, moment, slides)
    if (!reading?.kind) continue
    const { kind, own } = reading
    const lead = kind === 'lead'
    const word = lead || reading.slide ? reading.label : kind === 'chance' ? 'Chance taken' : GRADE[kind]
    out.set(m.ply_number, {
      kind, theirs: !own && !lead, stop: lead || (own && !GOOD.has(kind)), thread: reading.slide?.role === 'root' || undefined,
      word: own || lead ? word : `Their move: ${word.toLowerCase()}`,
    })
  }
  return out
}
const GOOD = new Set<MarkKind>(['brilliant', 'excellent', 'good'])

export interface GradeGroup { grade: StudyGrade; plies: number[] }

const GRADE_ORDER: StudyGrade[] = ['brilliant', 'excellent', 'good', 'inaccuracy', 'miss', 'mistake', 'blunder']

export function gradeGroups(moves: readonly StudyMove[], color: Color | null): GradeGroup[] {
  const own = moves.filter(m => m.classification && isOwn(m.ply_number, color))
  if (!own.length) return []
  return GRADE_ORDER
    .map(grade => ({ grade, plies: own.filter(m => gradeOf(m) === grade).map(m => m.ply_number) }))
    .filter(g => (g.grade !== 'brilliant' && g.grade !== 'miss') || g.plies.length > 0)
}
