export interface RibbonState {
  ply: number
  turn: number
  label: string
}

let state: RibbonState = { ply: 0, turn: 0, label: 'Start' }
const subs = new Set<(s: RibbonState) => void>()

export function publishRibbon(next: Partial<RibbonState>) {
  state = { ...state, ...next }
  subs.forEach((f) => f(state))
}

export function subscribeRibbon(f: (s: RibbonState) => void): () => void {
  subs.add(f)
  f(state)
  return () => { subs.delete(f) }
}
