export const plainPress = (e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

export function reviewAt(href: string, at: { card: number; list?: string | null; better?: boolean } | { ply: number }): string {
  const url = new URL(href)
  for (const key of ['chain', 'drew', 'show', 'at', 'card', 'list']) url.searchParams.delete(key)
  if ('ply' in at) url.searchParams.set('at', String(at.ply))
  else {
    url.searchParams.set('card', String(at.card))
    if (at.list) url.searchParams.set('list', at.list)
    if (at.better) url.searchParams.set('show', 'better')
  }
  return url.pathname + url.search
}

const MARK = 'chessicsBack'

export function noteArrival(href: string): void {
  try {
    if (typeof history.state?.[MARK] === 'boolean') return
    history.replaceState({ ...history.state, [MARK]: cameFrom(href, document.referrer, history.length, location.href) }, '')
  } catch {  }
}
export const backIsThere = (): boolean => history.state?.[MARK] === true

export function cameFrom(href: string, referrer: string, entries: number, here: string): boolean {
  if (!referrer || entries < 2) return false
  try {
    const from = new URL(referrer), to = new URL(href, here)
    return from.origin === to.origin && from.pathname === to.pathname
  } catch {
    return false
  }
}
