import { capturesOn, landingCheck, play, type LandingCheck, type LineMove } from './landing-square'
import type { CaptureTask } from './landing-grade'

interface Ply {
  san: string
  fen: string
  student: boolean
}

const PLIES: readonly Ply[] = [
  { san: 'Rc8', fen: '5r2/pkp1Q3/2p1p1p1/5q2/2P5/8/PP4PP/K2R4 b - - 4 30', student: false },
  { san: 'Qb4+', fen: '2r5/pkp1Q3/2p1p1p1/5q2/2P5/8/PP4PP/K2R4 w - - 5 31', student: true },
  { san: 'Ka8', fen: '2r5/pkp5/2p1p1p1/5q2/1QP5/8/PP4PP/K2R4 b - - 6 31', student: false },
  { san: 'a3', fen: 'k1r5/p1p5/2p1p1p1/5q2/1QP5/8/PP4PP/K2R4 w - - 7 32', student: true },
  { san: 'Rb8', fen: 'k1r5/p1p5/2p1p1p1/5q2/1QP5/P7/1P4PP/K2R4 b - - 0 32', student: false },
  { san: 'Qc5', fen: 'kr6/p1p5/2p1p1p1/5q2/1QP5/P7/1P4PP/K2R4 w - - 1 33', student: true },
  { san: 'Qxc5', fen: 'kr6/p1p5/2p1p1p1/2Q2q2/2P5/P7/1P4PP/K2R4 b - - 2 33', student: false },
]

export const COACH_SOURCE = { file: 'app/dev/review/fixture-loss.json', firstPly: 60, plies: PLIES } as const

export const COACH_STUDENT = 'white' as const

export type CoachMove = LineMove

export interface CoachSegment {
  replies: CoachMove[]
  pending: CoachMove | null
  step: number
}

export interface CoachStart extends CoachSegment {
  fen: string
  student: 'white' | 'black'
}

const studentPlies = () => PLIES.map((p, i) => ({ ...p, i })).filter(p => p.student && /^[NBRQ]/.test(p.san))

function moveAt(i: number): CoachMove {
  const m = play(PLIES[i].fen, PLIES[i].san)!
  return { from: m.from, to: m.to, san: m.san, fen: m.after }
}

function segment(step: number): CoachSegment {
  const students = studentPlies()
  const fromIndex = step < 0 ? 0 : students[step].i + 1
  const next = students[step + 1]
  const until = next ? next.i : PLIES.length
  const replies: CoachMove[] = []
  for (let i = fromIndex; i < until; i++) replies.push(moveAt(i))
  return { replies, pending: next ? moveAt(next.i) : null, step: step + 1 }
}

export function coachStart(): CoachStart {
  return { fen: PLIES[0].fen, student: COACH_STUDENT, ...segment(-1) }
}

export type CoachAction = 'stop' | 'next'

export type CoachVerdict = 'caught' | 'false-alarm' | 'missed' | 'fine'

export interface CoachAnswer {
  verdict: CoachVerdict
  move: CoachMove
  sentence: string
  capture: CoachMove | null
  recapture: CoachMove | null
  who: string | null
  wins: string | null
  takers: string[]
  task: CaptureTask | null
  reply: CoachMove | null
  next: CoachSegment | null
}

export const COACH_ANSWER_KEYS = ['verdict', 'move', 'sentence', 'capture', 'recapture', 'who', 'wins', 'takers', 'task', 'reply', 'next'] as const

export function captureTask(check: LandingCheck): CaptureTask {
  const square = check.move.to
  return {
    fen: check.move.fen,
    square,
    piece: check.move.piece,
    captures: capturesOn(check.move.fen, square)
      .filter(c => !c.promotion || c.promotion === 'q')
      .map(c => {
        const won = check.winning.find(w => w.from === c.from)
        return { from: c.from, to: c.to, san: c.san, wins: Boolean(won), haul: won?.haul ?? null }
      })
      .sort((a, b) => a.san.localeCompare(b.san)),
  }
}

export function coachAnswer(step: unknown, action: unknown): CoachAnswer | null {
  const students = studentPlies()
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 0 || step >= students.length) return null
  if (action !== 'stop' && action !== 'next') return null
  const ply = students[step]
  const check = landingCheck(ply.fen, ply.san)!
  const loose = check.landing === 'loose'
  const move = moveAt(ply.i)
  const theirs = (s: string) => s.replace(/\byour\b/g, 'the')
  const shown = { move, sentence: theirs(check.sentence), capture: check.capture, recapture: check.recapture, who: theirs(check.who), wins: theirs(check.wins), takers: check.takers }
  if (action === 'next') {
    if (!loose) return { verdict: 'fine', ...shown, task: null, reply: null, next: segment(step) }
    const after = PLIES[ply.i + 1]
    return { verdict: 'missed', ...shown, task: null, reply: after ? moveAt(ply.i + 1) : check.capture, next: null }
  }
  if (!loose) return { verdict: 'false-alarm', ...shown, task: null, reply: null, next: segment(step) }
  return { verdict: 'caught', move, sentence: `This is the board if ${move.san} lands.`, capture: null, recapture: null, who: null, wins: null, takers: [], task: captureTask(check), reply: null, next: null }
}
