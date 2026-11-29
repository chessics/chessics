export type ReviewKeyAction = 'back' | 'forward' | 'start' | 'end'

export const REVIEW_KEYS: Readonly<Record<string, ReviewKeyAction>> = {
  ArrowLeft: 'back',
  ArrowRight: 'forward',
  ArrowUp: 'start',
  ArrowDown: 'end',
}

export const REVIEW_KEY_HINT: Readonly<Record<ReviewKeyAction, string>> = {
  start: 'Start (↑)',
  back: 'Previous move (←)',
  forward: 'Next move (→)',
  end: 'End (↓)',
}

export interface ReviewKeyInput {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  shiftKey?: boolean
  defaultPrevented?: boolean
  tag?: string
}

export function reviewKeyAction(input: ReviewKeyInput): ReviewKeyAction | null {
  if (input.altKey || input.ctrlKey || input.metaKey || input.shiftKey) return null
  if (input.defaultPrevented) return null
  const tag = (input.tag ?? '').toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return null
  return REVIEW_KEYS[input.key] ?? null
}
