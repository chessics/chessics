import { isMateStanding, standing, standingClause, YOU_HAVE_MATE } from '@/lib/training/reveal'

export const MATE_CP = 9000

export function evalWords(cpWhite: number | null, userColor: 'white' | 'black' | null): string | null {
  if (cpWhite === null || !Number.isFinite(cpWhite)) return null
  if (userColor === 'white' || userColor === 'black') {
    const clause = standingClause(standing(userColor === 'white' ? cpWhite : -cpWhite), 'present')
    return clause.charAt(0).toUpperCase() + clause.slice(1)
  }
  const word = standing(cpWhite)
  if (isMateStanding(word)) return word === YOU_HAVE_MATE ? 'White has mate' : 'Black has mate'
  return `White is ${word}`
}

export function evalReceipt(cpWhite: number | null): string | null {
  if (cpWhite === null || !Number.isFinite(cpWhite)) return null
  if (cpWhite >= MATE_CP) return 'Engine: White mates'
  if (cpWhite <= -MATE_CP) return 'Engine: Black mates'
  const p = cpWhite / 100
  const n = p > 0 ? `+${p.toFixed(1)}` : p < 0 ? `−${Math.abs(p).toFixed(1)}` : '0.0'
  return `Engine: ${n} from White's side`
}

export function evalToWhitePercent(cp: number | null): number {
  if (cp === null) return 50
  const clamped = Math.max(-1500, Math.min(1500, cp))
  return ((Math.tanh(clamped / 500) + 1) / 2) * 100
}
