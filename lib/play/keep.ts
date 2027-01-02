import type { ClientMove } from './move'

const KEY = 'chessics:play'
const MARK = 'chessicsPlay'

export interface KeptGame { id: string; moves: ClientMove[] }

export function keepGame(id: string, moves: ClientMove[], carry?: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id, moves, carry }))
    if (history.state?.[MARK] !== id) history.replaceState({ ...history.state, [MARK]: id }, '')
  } catch {  }
}

export function keptGame(page: string): KeptGame | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    const id = kept?.id
    if (typeof id !== 'string' || (history.state?.[MARK] !== id && kept.carry !== page) || !Array.isArray(kept.moves)) return null
    const moves = kept.moves as ClientMove[]
    return moves.every(m => typeof m?.uci === 'string' && typeof m?.ms === 'number') ? { id, moves } : null
  } catch {
    return null
  }
}
