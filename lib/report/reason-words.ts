import type { InstanceFacts } from '../diagnosis/finding'
import type { CourseMove } from '../course/course'
import { PIECE, leadFacts, type BoardFact } from './names'
import type { Reason, ReasonKind } from './reason'

const HANGING = { moved: 'moved', lastmove: 'lastmove', left: 'lastmove', guard: 'guard', pin: 'pin' } as const
const isHanging = (k: ReasonKind): k is keyof typeof HANGING => k in HANGING

export const WHY = [
  { id: 'pawn', label: 'Lost a pawn', rule: 'your sudden blunder let your opponent win a pawn' },
  { id: 'fork', label: 'Allowed a double attack', rule: 'your sudden blunder let one move attack two of your pieces, or your king and a piece' },
  { id: 'trapped', label: 'Got a piece trapped', rule: 'your sudden blunder left a piece under attack with no safe square to go to' },
  { id: 'threat', label: 'Did not stop a threat', rule: 'your opponent’s best move was already strong before your sudden blunder, and still was after it' },
  { id: 'later', label: 'Lost a piece a few moves later', rule: 'your sudden blunder let your opponent win a piece within a few moves, not at once' },
  { id: 'promotes', label: 'Let a pawn promote', rule: 'your sudden blunder let your opponent’s pawn reach the last rank' },
  { id: 'winmissed', label: 'Missed a chance to win a piece', rule: 'you could have won a piece instead of the move you played' },
  { id: 'attack', label: 'Missed an attack', rule: 'one move was far better than any other, and it gave check or attacked a piece' },
  { id: 'matemissed', label: 'Missed a checkmate', rule: 'you could have forced checkmate within 5 moves instead of the move you played' },
  { id: 'only', label: 'Missed the only good move', rule: 'every move but one left you worse' },
] as const
export type WhyId = (typeof WHY)[number]['id']

export function factOf(r: Reason): BoardFact | null {
  if (r.kind === 'mate' && r.reply) return { kind: 'mate', reply: r.reply.san, moves: r.moves ?? undefined }
  if (!isHanging(r.kind) || !r.piece || r.piece === 'p' || !r.square || !r.taker) return null
  return { kind: HANGING[r.kind], piece: r.piece, square: r.square, taker: r.taker.piece, takerFrom: r.taker.from }
}

export function whyOf(r: Reason): WhyId | null {
  if (r.kind === 'none' || r.kind === 'mate') return null
  if (isHanging(r.kind)) return r.piece === 'p' ? 'pawn' : null
  if (r.kind === 'free') return 'winmissed'
  return r.kind
}

const bare = (san: string) => san.replace(/[+#!?]+$/, '')

export function whySentence(r: Reason): string {
  const it = r.piece && r.square ? `your ${PIECE[r.piece]} on ${r.square}` : ''
  switch (whyOf(r)) {
    case 'pawn': return r.taker ? `The ${PIECE[r.taker.piece]} on ${r.taker.from} could take ${it}.` : `Your opponent could win ${it}.`
    case 'fork': return `After ${bare(r.by!.san)}, your ${r.with === r.piece ? `two ${PIECE[r.piece!]}s` : `${PIECE[r.with!]} and ${PIECE[r.piece!]}`} were both under attack.`
    case 'trapped': return `After ${bare(r.by!.san)}, ${it} had no safe square.`
    case 'threat': return `Your opponent was already threatening ${bare(r.reply!.san)}.`
    case 'later': return `Your opponent could win ${it} a few moves later.`
    case 'promotes': return 'Your opponent’s pawn could promote.'
    case 'winmissed': return 'A better move would have won a piece.'
    case 'attack': return r.check ? 'A much better move gave check.' : 'A much better move attacked a piece.'
    case 'matemissed': return 'You could have forced checkmate.'
    case 'only': return 'Only one move was good here.'
    default: return ''
  }
}

export type Reasons = ReadonlyMap<string, Reason>
export const reasonAt = (reasons: Reasons | undefined, i: InstanceFacts) => reasons?.get(`${i.gameId}:${i.rootPly}`) ?? null

export function reasonedFacts(sudden: readonly InstanceFacts[], moves: readonly CourseMove[] | null, reasons: Reasons | undefined): {
  facts: Map<InstanceFacts, BoardFact>
  tookIt: ReadonlySet<InstanceFacts>
  why: (i: InstanceFacts) => Reason | null
} {
  const facts = leadFacts(sudden, moves)
  const tookIt = new Set(facts.keys())
  for (const i of sudden) {
    const r = tookIt.has(i) ? null : reasonAt(reasons, i)
    const fact = r && factOf(r)
    if (fact) facts.set(i, fact)
  }
  return { facts, tookIt, why: (i) => (facts.has(i) ? null : reasonAt(reasons, i)) }
}
