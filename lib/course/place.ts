import { CHAPTER_STEPS } from './steps-names'

export const PLACE_KEY = 'chessics.course.place'

export type Places = Readonly<Record<string, number>>

type Store = Pick<Storage, 'getItem' | 'setItem'>
const own = (): Store | null => {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readPlaces(raw: string | null): Places {
  try {
    const x: unknown = JSON.parse(raw ?? '{}')
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {}
    return Object.fromEntries(Object.entries(x).filter(([, at]) => Number.isInteger(at) && at > 0 && at < CHAPTER_STEPS.length))
  } catch {
    return {}
  }
}

export function rawPlaces(store: Store | null = own()): string | null {
  try {
    return store?.getItem(PLACE_KEY) ?? null
  } catch {
    return null
  }
}

export function reachStep(slug: string, step: number, store: Store | null = own()): void {
  const places = readPlaces(rawPlaces(store))
  if (step <= (places[slug] ?? 0)) return
  try {
    store?.setItem(PLACE_KEY, JSON.stringify({ ...places, [slug]: step }))
  } catch {
  }
}

export function chapterDoor(chapter: { n: number; slug: string }, at: number, base: string, ready = false): { label: string; href: string } {
  if (ready) return { label: `Prove chapter ${chapter.n}`, href: `${base}/${chapter.slug}?step=prove` }
  return { label: `${at ? 'Continue' : 'Start'} chapter ${chapter.n}`, href: `${base}/${chapter.slug}${at ? `?step=${CHAPTER_STEPS[at].key}` : ''}` }
}

export function pathDoor(chapter: { n: number; slug: string; start: string }, at: number): { label: string; href: string } {
  if (at >= 3) return { label: 'Practice again', href: `${chapter.slug}?step=practice` }
  if (at === 2) return { label: 'Continue to Practice', href: `${chapter.slug}?step=practice` }
  return { label: `${at === 1 ? 'Continue' : 'Start'} chapter ${chapter.n}`, href: chapter.start }
}
