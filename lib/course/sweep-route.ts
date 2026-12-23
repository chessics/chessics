import type { Square } from 'chess.js'
import { openSweep, sealSweep } from './sweep-ref'
import { hiddenSquares, judgeSweep, peekAt, SWEEP_PEEKS, type SweepAnswer, type SweepItem, type SweepResult } from './sweep'

export interface SweepPeekResponse {
  square: string
  type: string
  ref: string
  peeksLeft: number
}

export const SWEEP_PEEK_KEYS = ['square', 'type', 'ref', 'peeksLeft'] as const satisfies readonly (keyof SweepPeekResponse)[]

export type SweepResponse =
  | { status: 200; body: SweepPeekResponse | SweepResult }
  | { status: 400 | 404; body: { error: string } }

const SQUARE = /^[a-h][1-8]$/

export function handleSweep(
  raw: unknown,
  ctx: { key: Buffer; userId: string; find: (gameId: string, ply: number) => SweepItem | null }
): SweepResponse {
  const body = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const target = openSweep(ctx.key, ctx.userId, body.ref)
  if (!target) return { status: 400, body: { error: 'bad_request' } }
  const item = ctx.find(target.gameId, target.ply)
  if (!item) return { status: 404, body: { error: 'not_found' } }
  const hidden = hiddenSquares(item) as string[]
  if (target.peeked.some(s => !hidden.includes(s))) return { status: 400, body: { error: 'bad_request' } }

  if (body.action === 'peek') {
    const square = body.square
    if (typeof square !== 'string' || !SQUARE.test(square) || target.peeked.includes(square)) return { status: 400, body: { error: 'bad_request' } }
    if (target.peeked.length >= SWEEP_PEEKS) return { status: 400, body: { error: 'no_peeks_left' } }
    const type = peekAt(item, square)
    if (!type) return { status: 400, body: { error: 'bad_request' } }
    const peeked = [...target.peeked, square]
    return {
      status: 200,
      body: {
        square,
        type,
        ref: sealSweep(ctx.key, ctx.userId, { gameId: target.gameId, ply: target.ply, peeked }),
        peeksLeft: SWEEP_PEEKS - peeked.length,
      },
    }
  }

  if (body.action === 'answer') {
    let answer: SweepAnswer
    if (body.answer === 'safe') answer = { answer: 'safe' }
    else if (body.answer === 'taken' && typeof body.capturer === 'string' && hidden.includes(body.capturer)) answer = { answer: 'taken', capturer: body.capturer as Square }
    else return { status: 400, body: { error: 'bad_request' } }
    const r = judgeSweep(item, answer)
    return {
      status: 200,
      body: {
        outcome: r.outcome,
        correct: r.correct,
        verdict: r.verdict,
        pieces: r.pieces.map(p => ({ square: p.square, type: p.type })),
        move: { from: r.move.from, to: r.move.to },
        line: r.line.map(m => ({ from: m.from, to: m.to })),
        sentence: r.sentence,
        pick: r.pick,
        said: r.said,
      },
    }
  }
  return { status: 400, body: { error: 'bad_request' } }
}
