import { Chess } from 'chess.js'
import { MAX_MOVE_MS, ruleOutcome, sideToMove, type Outcome } from './game'
import type { ClientMove } from './move'
import type { PlaySetup } from './setup'

export type PlayStatus = 'user' | 'engine' | 'failed' | 'over'

export interface PlayState {
  status: PlayStatus
  fen: string
  lastMove: [string, string] | null
  moves: ClientMove[]
  sans: string[]
  since: number
  outcome: Outcome | null
}

type Start = Pick<PlaySetup, 'initialFen' | 'prefix' | 'startFen' | 'userColor' | 'before'>

const squares = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

export function stateAfter(setup: Start, moves: ClientMove[], now: number): PlayState | null {
  const chess = new Chess(setup.initialFen)
  const sans: string[] = []
  try {
    for (const uci of setup.prefix) chess.move(squares(uci))
    for (const { uci } of moves) {
      if (sans.length && ruleOutcome(chess, setup.userColor)) return null
      sans.push(chess.move(squares(uci)).san)
    }
  } catch {
    return null
  }
  const fen = chess.fen()
  const outcome = ruleOutcome(chess, setup.userColor)
  const last = moves[moves.length - 1]?.uci
  return {
    status: outcome ? 'over' : sideToMove(fen) === setup.userColor ? 'user' : 'engine',
    fen, moves, sans, since: now, outcome,
    lastMove: last ? [last.slice(0, 2), last.slice(2, 4)] : setup.before && [setup.before.from, setup.before.to],
  }
}

export const initialState = (setup: Start, now: number): PlayState => stateAfter(setup, [], now)!

const play = (setup: Start, s: PlayState, uci: string, now: number): PlayState =>
  stateAfter(setup, [...s.moves, { uci, ms: Math.min(MAX_MOVE_MS, Math.max(0, Math.round(now - s.since))) }], now) ?? s

export const userMove = (setup: Start, s: PlayState, uci: string, now: number) => (s.status === 'user' ? play(setup, s, uci, now) : s)

export const engineMove = (setup: Start, s: PlayState, uci: string, now: number) => (s.status === 'engine' ? play(setup, s, uci, now) : s)

export const engineFailed = (s: PlayState): PlayState => (s.status === 'engine' ? { ...s, status: 'failed' } : s)

export const retry = (s: PlayState, now: number): PlayState => (s.status === 'failed' ? { ...s, status: 'engine', since: now } : s)

function keptMoves(setup: Start, s: PlayState): number | null {
  const first = sideToMove(setup.startFen) === setup.userColor ? 0 : 1
  const last = s.moves.length - 1
  const own = (last - first) % 2 === 0 ? last : last - 1
  return own >= first ? own : null
}

export const canTakeBack = (setup: Start, s: PlayState) => keptMoves(setup, s) !== null

export function takeBack(setup: Start, s: PlayState, now: number): PlayState {
  const kept = keptMoves(setup, s)
  return (kept === null ? null : stateAfter(setup, s.moves.slice(0, kept), now)) ?? s
}
