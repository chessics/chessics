import type { Color, Result } from '@/lib/supabase/types'
import type { Stop, StopRole } from './recorder/types'
import { keyMomentSentences, type KeyMoment } from './key-moment'
import { toUserEval } from '@/lib/chains/stands-alone'
import { afterItWords, isMateStanding, standing, standingClause } from '@/lib/training/reveal'
import { pgnHeader } from '@/lib/clock'
import { momentBrush, type IncidentSlide } from './incident'

export type SentenceKey = 'standing_before' | 'key_moment' | 'reply' | 'slide' | 'game_end'

export const MIN_STOPS = 3

export const STOP_LABEL: Record<StopRole, string> = {
  before_turn: 'Before the move',
  turn: 'The move',
  reply: 'The reply',
  end: 'Where it ended',
}

export interface WalkMove {
  ply_number: number
  san: string
  eval_before: number | null
  eval_after: number | null
}

export interface WalkInput {
  moment: KeyMoment | null
  moves: readonly WalkMove[]
  userColor: Color | null
  result: Result | null
  pgn: string | null
  slide: IncidentSlide | null
}

const isUserPly = (ply: number, color: Color) => (color === 'white' ? ply % 2 === 1 : ply % 2 === 0)

export function beforeTurnSentence(moment: KeyMoment): string {
  return `${cap(standingClause(moment.before, 'past'))} before ${moment.san}.`
}

export function turnSentence(moment: KeyMoment): string | null {
  if ((moment.kind === 'alone' || moment.kind === 'drop') && moment.before !== moment.after) {
    if (isMateStanding(moment.before) || isMateStanding(moment.after)) {
      return `Before ${moment.san} ${standingClause(moment.before, 'past')}; after it, ${afterItWords(moment.before, moment.after)}.`
    }
    return `With ${moment.san} you went from ${moment.before} to ${moment.after}.`
  }
  return keyMomentSentences(moment)[0] ?? null
}

export function replySentence(move: WalkMove, userColor: Color): string {
  const who = isUserPly(move.ply_number, userColor) ? 'You' : 'They'
  if (move.eval_after === null || !Number.isFinite(move.eval_after)) return `${who} replied ${move.san}.`
  if (move.san.endsWith('#')) return `${who} replied ${move.san}, which is checkmate.`
  return `${who} replied ${move.san}, and ${standingClause(standing(toUserEval(move.eval_after, userColor)), 'past')}.`
}

export function gameEndSentence(result: Result | null, pgn: string | null): string | null {
  if (result !== 'win' && result !== 'loss' && result !== 'draw') return null
  if (result === 'draw') return 'The game was drawn.'
  const how = (pgn && pgnHeader(pgn, 'Termination')) ?? ''
  const won = result === 'win'
  if (/\b(?:on time|time forfeit|timeout)\b/i.test(how)) return won ? 'You won on time.' : 'You lost on time.'
  if (/\bcheckmate\b/i.test(how)) return won ? 'You won by checkmate.' : 'You were checkmated.'
  if (/\bresignation\b/i.test(how)) return won ? 'Your opponent resigned.' : 'You resigned.'
  return won ? 'You won the game.' : 'You lost the game.'
}

export function walkStops({ moment, moves, userColor, result, pgn, slide }: WalkInput): Stop[] {
  if (!moment || !userColor) return []
  const byPly = new Map(moves.map(m => [m.ply_number, m]))
  if (!byPly.has(moment.ply)) return []
  const stops: Stop[] = []
  if (moment.ply >= 2) stops.push({ ply: moment.ply - 1, role: 'before_turn', sentenceKey: 'standing_before' })
  stops.push({ ply: moment.ply, role: 'turn', sentenceKey: 'key_moment' })
  const replyNamed = moment.kind === 'won' && moment.reply !== null
  const reply = byPly.get(moment.ply + 1)
  if (reply && !replyNamed) stops.push({ ply: reply.ply_number, role: 'reply', sentenceKey: 'reply' })
  const last = stops[stops.length - 1].ply
  if (slide && slide.root.ply === moment.ply && slide.blunder.ply > last && byPly.has(slide.blunder.ply)) {
    stops.push({ ply: slide.blunder.ply, role: 'end', sentenceKey: 'slide' })
  } else {
    const end = Math.max(...moves.map(m => m.ply_number))
    if (end >= last && gameEndSentence(result, pgn)) stops.push({ ply: end, role: 'end', sentenceKey: 'game_end' })
  }
  return stops.length >= MIN_STOPS ? stops : []
}

export function walkSentence(stop: Stop, input: WalkInput): string | null {
  const { moment, moves, userColor, result, pgn, slide } = input
  if (!moment || !userColor) return null
  switch (stop.sentenceKey as SentenceKey) {
    case 'standing_before': return beforeTurnSentence(moment)
    case 'key_moment': return turnSentence(moment)
    case 'reply': {
      const move = moves.find(m => m.ply_number === stop.ply)
      return move ? replySentence(move, userColor) : null
    }
    case 'slide': return slide?.sentence ?? null
    case 'game_end': return gameEndSentence(result, pgn)
    default: return null
  }
}

export type StopBoard = { mode: 'after'; ply: number } | { mode: 'before'; ply: number; brush: string }

export function stopBoard(stop: Stop, moment: KeyMoment): StopBoard {
  if (stop.role === 'turn') return { mode: 'before', ply: stop.ply, brush: momentBrush(moment.kind) }
  if (stop.sentenceKey === 'slide') return { mode: 'before', ply: stop.ply, brush: 'chain_blunder' }
  return { mode: 'after', ply: stop.ply }
}

export type WalkAction = 'next' | 'back' | 'first' | 'last' | 'leave'

export function walkKey(key: string): WalkAction | null {
  switch (key) {
    case 'ArrowRight': case 'ArrowDown': return 'next'
    case 'ArrowLeft': case 'ArrowUp': return 'back'
    case 'Home': return 'first'
    case 'End': return 'last'
    case 'Escape': return 'leave'
    default: return null
  }
}

export function walkIndex(action: WalkAction, index: number, count: number): number | null {
  if (action === 'leave' || count <= 0) return null
  if (action === 'first') return 0
  if (action === 'last') return count - 1
  const next = index + (action === 'next' ? 1 : -1)
  return Math.max(0, Math.min(count - 1, next))
}

export function replyExerciseStop(stops: readonly Stop[], exerciseTurnPly: number | null): number {
  if (exerciseTurnPly === null) return -1
  const turn = stops.findIndex(s => s.role === 'turn')
  if (turn < 0 || stops[turn].ply !== exerciseTurnPly) return -1
  return stops[turn + 1]?.role === 'reply' && stops[turn + 1].ply === exerciseTurnPly + 1 ? turn : -1
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
