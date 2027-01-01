export const SCENES = ['hall', 'game-1', 'game-3', 'game-5', 'game-8', 'four', 'rise'] as const
export const REPORT = SCENES.length - 1
export const STILLS = SCENES.map((name) => (name === 'four' ? 'hall' : name === 'rise' ? null : name))

export const SAYS_AT = [5.9, 1.7, 1.7, 1.7, 1.7, 1.1, 2] as const

export const NAMED_AT = [3.45, 3.45, 4.6, 4.1] as const

export const HELD = 0.35
export const PACE = 1.15, HURRY = 2.1
export const FIRST_PACE = 1.34
const FAR = 2

export interface Showing { at: number; film: string | null; done: boolean }

export const filmTo = (at: number, back: boolean) => (back ? `${SCENES[at + 1]}-back` : SCENES[at]!)

export function nextMove(now: Showing, want: number, ready: (film: string) => boolean): Showing {
  const gap = want - now.at
  const first = now.film === SCENES[0] && !now.done
  if (gap === 0) return now
  if (Math.abs(gap) <= FAR) {
    if (now.film !== null && !first) return now
    const at = now.at + Math.sign(gap), film = filmTo(at, gap < 0)
    if (ready(film)) return { at, film, done: true }
  }
  return { at: want, film: null, done: true }
}
