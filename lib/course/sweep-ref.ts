import { openText, sealText, UUID } from './try-ref'
import { SWEEP_PEEKS } from './sweep'

const KIND = 'sweep1'
const SQUARE = /^[a-h][1-8]$/

export interface SweepTarget {
  gameId: string
  ply: number
  peeked: string[]
}

export function sealSweep(key: Buffer, userId: string, t: SweepTarget): string {
  return sealText(key, userId, `${KIND}:${t.gameId}:${t.ply}:${t.peeked.join(',')}`)
}

export function openSweep(key: Buffer, userId: string, ref: unknown): SweepTarget | null {
  const text = openText(key, userId, ref)
  if (text === null) return null
  const [kind, gameId, plyText, peekText, extra] = text.split(':')
  if (kind !== KIND || extra !== undefined || peekText === undefined) return null
  if (!UUID.test(gameId ?? '') || !/^[1-9][0-9]{0,3}$/.test(plyText ?? '')) return null
  const peeked = peekText === '' ? [] : peekText.split(',')
  if (peeked.length > SWEEP_PEEKS || peeked.some(s => !SQUARE.test(s)) || new Set(peeked).size !== peeked.length) return null
  return { gameId, ply: Number(plyText), peeked }
}
