import { Chess, type Square } from 'chess.js'
import { exchangeCapture, winsBy } from './board-habits'
import { chapterOf, CHAPTERS, type ChapterKey, type CourseMove } from './course'
import { checkMove, type HabitCheck } from './check'
import type { TryResult } from './finish'
import { landingCheck } from './landing-square'
import { mateThreat } from './mate-threat'
import { threatAfter, type Threat } from './path-boards'
import { moveNumber } from './steps'
import { NOT_ASKED, readTry, strikes, type TryRead } from './try-engine'
import { refutation } from './verified-cases'
import { costSays } from './why'
import type { GradingEngine } from '../training/grading'
import type { Color } from '../supabase/types'

export interface CheckedMove {
  from: string
  to: string
  san: string
  repeats: boolean
  verdict: string
  sentence: string
  reply: Step | null
  then: Step | null
  note: string | null
  why?: Why
}

export interface Why {
  stands: string
  line: string[]
  better: CheckedMove | null
}

interface Step {
  from: string
  to: string
  san: string
}

export interface CourseAnswer {
  chapter: ChapterKey
  rule: string
  yours: CheckedMove | null
  game: CheckedMove & { moveNumber: string }
}

export const COURSE_ANSWER_KEYS = ['chapter', 'rule', 'yours', 'game'] as const satisfies readonly (keyof CourseAnswer)[]

export type AnswerFailure = 'not_a_chapter_position' | 'illegal_move'

export function courseAnswer(row: CourseMove, previous: CourseMove | undefined, color: Color, move: string | null): CourseAnswer | AnswerFailure {
  const key = chapterOf(row, previous, color)
  return key ? answerAs(key, row, previous, move) : 'not_a_chapter_position'
}

function answerAs(key: ChapterKey, row: CourseMove, previous: CourseMove | undefined, move: string | null): CourseAnswer | 'illegal_move' {
  const prevFenBefore = previous && previous.fen_after === row.fen_before ? previous.fen_before : null
  const checked = (m: { from: string; to: string; san: string; promotion?: string }): CheckedMove => {
    const check = checkMove({ key, fenBefore: row.fen_before, prevFenBefore, move: { from: m.from, to: m.to, promotion: m.promotion } })!
    const after = new Chess(row.fen_before).move(m.san).after
    const wrong = check.repeats && key !== 'mate' ? boardRefutes(key, row.fen_before, m, after, check.square) : null
    if (wrong) return { from: m.from, to: m.to, san: m.san, repeats: false, ...wrong, note: null }
    const threat = check.repeats
      ? threatAfter({ key, fenBefore: row.fen_before, san: m.san, lastMove: prevFenBefore ? { fen: prevFenBefore } : null, reply: key === 'mate' ? mateThreat(after) : null })
      : null
    return {
      from: m.from,
      to: m.to,
      san: m.san,
      repeats: check.repeats,
      verdict: verdict(key, check, threat),
      sentence: said(key, check, threat),
      reply: threat && step(threat),
      then: null,
      note: null,
    }
  }
  let yours: CourseAnswer['yours'] = null
  if (move !== null) {
    const played = legal(row.fen_before, { from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
    if (!played) return 'illegal_move'
    yours = checked(played)
  }
  return {
    chapter: key,
    rule: CHAPTERS.find(c => c.key === key)!.rule,
    yours,
    game: { ...checked(new Chess(row.fen_before).move(row.san)), moveNumber: moveNumber(row.ply_number) },
  }
}

const step = (m: Step): Step => ({ from: m.from, to: m.to, san: m.san })

const MISTAKE = 'Taking it is a mistake'

function boardRefutes(key: 'moved' | 'lastmove', fenBefore: string, m: { from: string; to: string; promotion?: string }, after: string, square: string | undefined): Pick<CheckedMove, 'verdict' | 'sentence' | 'reply' | 'then'> | null {
  if (key === 'moved') {
    const c = landingCheck(fenBefore, m)
    if (!c || c.landing === 'loose' || !c.capture) return null
    const trap = c.landing === 'even' && c.wins.startsWith('Nothing: then') ? c.recapture : null
    return { verdict: trap ? MISTAKE : c.landing === 'pawn-down' ? 'A pawn down' : "They can't win it", sentence: c.sentence, reply: step(c.capture), then: trap && step(trap) }
  }
  const capture = square ? exchangeCapture(after, square as Square) : null
  const back = capture && refutation(capture, 0)
  return back && { verdict: MISTAKE, sentence: turned(capture!.san, back.line[1].san), reply: step(back.line[0]), then: step(back.line[1]) }
}

const turned = (capture: string, answer: string) => `If ${capture}, you have ${answer}.`

function claimed(key: ChapterKey, fenBefore: string, prevFenBefore: string | null, yours: CheckedMove): string[] {
  if (yours.then || key === 'mate') return []
  if (yours.reply) return [yours.reply.san]
  const square = checkMove({ key, fenBefore, prevFenBefore, move: yours.san })?.square
  const capture = square ? exchangeCapture(new Chess(fenBefore).move(yours.san).after, square as Square) : null
  return capture ? [capture.san] : []
}

const PIECES: Record<string, string> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }

function taken(fenBefore: string, san: string): string | undefined {
  const m = new Chess(fenBefore).move(san)
  return winsBy(m) >= 2 ? PIECES[m.captured!] : undefined
}

function betterMove(fenBefore: string, best: NonNullable<TryRead['best']>): CheckedMove {
  const piece = taken(fenBefore, best.san)
  const leaves = best.leaves === 'you have mate' ? 'it gives you mate' : `it leaves you ${best.leaves}`
  return { ...step(best), repeats: false, verdict: piece ? `Takes their ${piece}` : 'Better', sentence: `${best.san} was better: ${piece ? `it takes their ${piece}` : leaves}.`, reply: null, then: null, note: null }
}

function passedUp(fenBefore: string, best: TryRead['best'], game: string): string {
  if (best?.san !== game) return 'The engine finds a clearly better move here.'
  const piece = taken(fenBefore, game)
  return piece ? `Their ${piece} was there to take, and in the game you took it with ${game}.` : `In the game you found ${game}, which was clearly better.`
}

export function withEngine(yours: CheckedMove, captures: readonly string[], read: TryRead | null, fenBefore: string, game: string, naming = false): CheckedMove {
  if (!read) return { ...yours, note: NOT_ASKED }
  const better = naming && read.best && read.best.san !== game ? betterMove(fenBefore, read.best) : null
  const loss = read.why?.loss
  const why = (line: string[] = []) => (read.why ? { why: { stands: read.why.stands, line, better } } : {})
  const capture = captures[0]
  const taking = capture ? read.taking[capture] : undefined
  if (capture && !taking) return { ...yours, note: NOT_ASKED }
  if (read.good) {
    const sentence = yours.repeats && taking?.right ? `They can take with ${capture}, and you still stand as well as before.` : yours.then ? yours.sentence : taking && !taking.right && taking.answer ? turned(capture, taking.answer.san) : 'The engine finds nothing clearly better.'
    return { ...yours, repeats: false, verdict: 'A good move', sentence, reply: yours.then ? yours.reply : null }
  }
  if (taking?.right) return yours
  if (read.misses) return { ...yours, repeats: false, verdict: 'You missed something better', sentence: better?.sentence ?? passedUp(fenBefore, read.best, game), reply: null, then: null, ...why() }
  if (taking || yours.then) {
    const say = taking ? (taking.answer ? turned(capture, taking.answer.san) : `${capture} costs them more than it wins.`) : yours.sentence
    const better = read.costs && read.reply ? `${say.slice(0, -1)}, but ${read.reply.san} is better for them.` : say
    const then = taking ? taking.answer && step(taking.answer) : yours.then
    return { ...yours, repeats: false, verdict: MISTAKE, sentence: better, reply: then && yours.reply, then: yours.reply && then, ...why() }
  }
  if (read.costs && !loss && !(read.reply && strikes(read.reply))) return { ...yours, verdict: 'There was a better move', sentence: better?.sentence ?? passedUp(fenBefore, read.best, game), ...why() }
  if (read.costs && read.reply) return { ...yours, verdict: 'It costs you elsewhere', sentence: costSays(read.reply.san, read.why), reply: step(read.reply), ...why(loss?.line) }
  return yours
}

export async function courseAnswerChecked(row: CourseMove, previous: CourseMove | undefined, color: Color, move: string | null, engine: GradingEngine, naming = false): Promise<CourseAnswer | AnswerFailure> {
  const answer = courseAnswer(row, previous, color, move)
  return typeof answer === 'string' ? answer : (await engineRead(answer, row, previous, engine, naming)).answer
}

async function engineRead(answer: CourseAnswer, row: CourseMove, previous: CourseMove | undefined, engine: GradingEngine, naming: boolean): Promise<{ answer: CourseAnswer; read?: TryRead | null }> {
  const { yours, chapter, game } = answer
  if (!yours || yours.san === game.san || (chapter === 'mate' && yours.repeats)) return { answer }
  const captures = claimed(chapter, row.fen_before, previous && previous.fen_after === row.fen_before ? previous.fen_before : null, yours)
  const read = await readTry(row.fen_before, yours.san, captures, engine)
  return { answer: { ...answer, yours: withEngine(yours, captures, read, row.fen_before, game.san, naming) }, read }
}

export async function finishAnswer(target: { key: ChapterKey; kind: 'slip' | 'save' }, row: CourseMove, previous: CourseMove | undefined, move: string | null, engine: GradingEngine, naming = false): Promise<{ answer: CourseAnswer; result: TryResult } | 'illegal_move'> {
  const first = answerAs(target.key, row, previous, move)
  if (typeof first === 'string') return first
  const { answer, read } = await engineRead(first, row, previous, engine, naming)
  const { yours, game } = answer
  if (!yours) return { answer, result: 'shown' }
  if (yours.san === game.san) return { answer, result: target.kind === 'save' ? 'held' : 'missed' }
  if (read === undefined) return { answer, result: yours.repeats ? 'missed' : 'held' }
  if (read === null || yours.note) return { answer, result: 'unread' }
  return { answer, result: yours.repeats || read.costs || read.misses ? 'missed' : 'held' }
}

function said(key: ChapterKey, check: HabitCheck, threat: Threat | null): string {
  if (!threat || key === 'mate') return check.sentence
  return key === 'lastmove' ? `Their last move put it in danger, and they take it with ${threat.san}.` : threat.sentence
}

function verdict(key: ChapterKey, check: HabitCheck, threat: Threat | null): string {
  if (check.repeats) {
    if (key === 'mate') return check.sentence.includes('force mate') ? 'They can force mate' : 'They mate you'
    return threat ? `They take your ${threat.takes}` : 'They can take it'
  }
  if (check.sentence.endsWith('a pawn down.')) return 'A pawn down'
  if (key === 'mate') return 'No quick mate'
  if (key === 'moved') return /moves (a pawn|your king)/.test(check.sentence) ? 'No piece to take' : "They can't win it"
  return check.sentence.includes("isn't stored") ? 'Not checked' : 'Saved'
}

function legal(fen: string, m: { from: string; to: string; promotion?: string }) {
  for (const promotion of [m.promotion, 'q']) {
    try {
      const played = new Chess(fen).move({ from: m.from, to: m.to, promotion })
      if (played) return { from: played.from, to: played.to, promotion: played.promotion, san: played.san }
    } catch {
    }
  }
  return null
}
