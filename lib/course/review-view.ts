import { Chess } from 'chess.js'
import { captureTask } from './landing-coach'
import type { CaptureTask } from './landing-grade'
import { landingCheck } from './landing-square'
import type { FiveGameReview as Review, Occurrence, UncountedMove } from './five-game-review'
import { plainLine } from './verified-cases'

export interface ReviewHit {
  game: number
  played: string
  move: { from: string; to: string }
  task: CaptureTask
  lines: Record<string, { sans: string[]; text: string }>
}

export interface ReviewCell {
  game: number
  day: string | null
  hits: number[]
  notes: string[]
  moves: number
  open: number
}

export interface ReviewView {
  answer: string
  under: string
  cells: ReviewCell[]
  hits: ReviewHit[]
}

export const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`

export function numbered(fen: string, line: readonly string[]): string[] {
  const [, turn, , , , move] = fen.split(' ')
  let n = Number(move)
  let white = turn === 'w'
  return line.map(san => {
    const text = n + (white ? '.' : '...') + san
    if (!white) n++
    white = !white
    return text
  })
}

export const written = (line: readonly string[]) => line.map((m, i) => (i ? m.replace(/^\d+\.{3}/, '') : m)).join(' ')

export function why(hit: UncountedMove, line: string): string {
  switch (hit.why) {
    case 'mate': return hit.line[hit.line.length - 1].endsWith('#') ? `If they take, you mate: ${line}.` : `If they take, you force mate: ${line}.`
    case 'promotion': return `If they take, you promote: ${line}.`
    case 'winning': return 'You were still winning after it.'
    case 'unconfirmed': return 'No engine check on this move yet.'
  }
}

function hitOf(hit: Occurrence, game: number): ReviewHit {
  const check = landingCheck(hit.fen_before, hit.san)!
  const task = captureTask(check)
  task.captures = task.captures.filter(c => !c.san.includes('=') || c.san.includes('=Q'))
  if (!task.captures.some(c => c.wins)) task.captures = task.captures.map(c => ({ ...c, wins: c.san === hit.line[0] }))
  const lines: ReviewHit['lines'] = {}
  for (const { san, wins } of task.captures) {
    if (!wins) continue
    const capture = new Chess(task.fen).move(san)
    const sans = [san, ...plainLine(capture.after, capture.to).line.map(m => m.san)]
    lines[san] = { sans, text: written(numbered(task.fen, sans)) }
  }
  const { from, to } = check.move
  return { game, played: numbered(hit.fen_before, [hit.san])[0], move: { from, to }, task, lines }
}

function answer({ totals, slots }: Review): string {
  const played = slots.filter(s => s.status !== 'pending')
  if (!played.length) return 'No games to check yet.'
  if (!totals.eligibleMoves) return played.some(s => s.status === 'partial') ? `${played.length === 1 ? 'This game' : 'These games'} couldn’t be checked.` : 'There were no piece moves to check.'
  const over = played.some(s => s.status === 'partial')
    ? totals.eligibleMoves === 1 ? 'the one move checked' : `the ${totals.eligibleMoves} moves checked`
    : played.length === 1 ? 'one game' : `${GAMES[played.length]} games`
  if (totals.occurrences) return `You left ${totals.occurrences === 1 ? 'one piece' : `${totals.occurrences} pieces`} to be taken in ${over}.`
  return totals.uncounted ? `No slip counted in ${over}.` : `You left no piece to be taken in ${over}.`
}

function under({ totals, slots }: Review): string {
  const played = slots.filter(s => s.status !== 'pending')
  const left = slots.length - played.length
  if (!played.length) return 'Your first five games after practice are checked here.'
  const base = !totals.eligibleMoves
    ? played.some(s => s.status === 'partial') ? `The moves of ${played.length === 1 ? 'this game' : 'these games'} are missing or cut short.` : 'Only knight, bishop, rook and queen moves are checked.'
    : played.some(s => s.status === 'partial') ? 'From your first games after practice.' : `${count(totals.eligibleMoves, 'move')} checked in your first games after practice.`
  return left && !totals.occurrences ? `${base} ${left === 1 ? 'The next game you play goes' : `The next ${GAMES[left]} you play go`} here too.` : base
}

const GAMES = ['no', 'one', 'two', 'three', 'four', 'five']

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function notesOf({ status, eligibleMoves, occurrences, uncounted }: Review['slots'][number]): string[] {
  if (status === 'pending') return ['Not played yet']
  const out: string[] = []
  if (status === 'partial') return [eligibleMoves ? `Only ${count(eligibleMoves, 'move')} checked` : 'No moves could be checked']
  if (!eligibleMoves) out.push('No piece moves to check')
  else if (!occurrences.length && !uncounted.length) out.push('None')
  if (uncounted.length) out.push(`${uncounted.length} not counted`)
  return out
}

export function reviewView(review: Review): ReviewView {
  const hits: ReviewHit[] = []
  const cells = review.slots.map((slot, i): ReviewCell => ({
    game: i + 1,
    day: slot.game?.played_at ? day(slot.game.played_at) : null,
    hits: slot.occurrences.map(hit => hits.push(hitOf(hit, i + 1)) - 1),
    notes: notesOf(slot),
    moves: slot.eligibleMoves,
    open: slot.uncounted.length,
  }))
  return { answer: answer(review), under: under(review), cells, hits }
}
