import { Chess, type Color, type Move, type Square } from 'chess.js'
import { CAPTURE_PIECES } from '../board/played-capture'
import { MATE_SCORE_CP } from '../training/grading'
import { standing } from '../training/reveal'
import { staticExchange } from './board-habits'

export const LINE_PLIES = 9
const LOST = 2

type Counts = Record<'p' | 'n' | 'b' | 'r' | 'q', number>
const KINDS = ['q', 'r', 'b', 'n', 'p'] as const

function counts(board: Chess, color: Color): Counts {
  const c: Counts = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  for (const p of board.board().flat()) if (p && p.color === color && p.type !== 'k') c[p.type]++
  return c
}
const worth = (c: Counts) => KINDS.reduce((sum, k) => sum + c[k] * CAPTURE_PIECES[k][1], 0)

const listed = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0])
const NUMBERS = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
const named = (c: Counts) => KINDS.filter(k => c[k] > 0).map(k => `${NUMBERS[c[k]]} ${CAPTURE_PIECES[k][0]}${c[k] > 1 ? 's' : ''}`)

function lossOf(mine: [Counts, Counts], theirs: [Counts, Counts]): string | null {
  const gone = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  const won = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  for (const k of KINDS) {
    const net = mine[0][k] - mine[1][k] - (theirs[0][k] - theirs[1][k])
    if (net > 0) gone[k] = net
    if (net < 0) won[k] = -net
  }
  for (const [a, b] of [['b', 'n'], ['n', 'b']] as const) {
    const even = Math.min(gone[a], won[b])
    gone[a] -= even
    won[b] -= even
  }
  const lost = named(gone)
  if (!lost.length) return null
  const got = named(won)
  return `you lose ${listed(lost)}${got.length ? ` for ${listed(got)}` : ''}`
}

export interface Loss {
  line: string[]
  says: string
}

export function lossIn(fenBefore: string, san: string, pv: readonly string[]): Loss | null {
  const board = new Chess(fenBefore)
  const me = board.turn()
  const you = me === 'w' ? 'b' : 'w'
  const start = { mine: counts(board, me), theirs: counts(board, you) }
  const at: Array<{ move: Move; mine: Counts; theirs: Counts; down: number; promoted: boolean }> = []
  try {
    board.move(san)
    for (const uci of pv.slice(0, LINE_PLIES + 2)) {
      const move = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      const [mine, theirs] = [counts(board, me), counts(board, you)]
      at.push({ move, mine, theirs, down: worth(start.mine) - worth(mine) - (worth(start.theirs) - worth(theirs)), promoted: Boolean(move.promotion) || Boolean(at[at.length - 1]?.promoted) })
    }
  } catch {
    return null
  }
  const upTo = (i: number) => at.slice(0, i + 1).map(x => x.move.san)
  for (let i = 0; i < Math.min(at.length, LINE_PLIES); i++) {
    if (at[i].move.san.endsWith('#') && at[i].move.color === you) return { line: upTo(i), says: 'they mate you' }
    const next = at.slice(i, i + 3)
    if (next.some(x => x.down < LOST)) continue
    const j = i + next.findIndex(x => x.down === Math.min(...next.map(y => y.down)))
    const { move, mine, theirs, promoted } = at[j]
    if (j === at.length - 1 && move.color === you && staticExchange(move.after, move.to as Square) >= 1) continue
    const says = promoted ? (move.color === you && move.promotion ? 'they get a new queen' : null) : lossOf([start.mine, mine], [start.theirs, theirs])
    if (says) return { line: upTo(j), says }
  }
  return null
}

const figure = (cp: number) => {
  const n = Math.abs(cp / 100).toFixed(1)
  return n === '0.0' ? n : `${cp > 0 ? '+' : '−'}${n}`
}
export const reading = (cp: number) => (cp >= MATE_SCORE_CP ? 'you have mate' : cp <= -MATE_SCORE_CP ? 'they have mate' : `${standing(cp)} (${figure(cp)})`)

export const stands = (before: number, after: number) => `Engine, for you: ${reading(before)} before, ${reading(after)} after.`

export function costSays(reply: string, why: { loss: Loss | null; takingBack: boolean } | null): string {
  const says = why?.loss?.says
  if (reply.endsWith('#')) return `They mate you with ${reply}.`
  return `They answer with ${reply}${says ? `, and ${why.takingBack ? 'if you take back, ' : ''}${says}` : ''}.`
}
