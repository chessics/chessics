export interface Progress {
  pinned: number
  enter: number
  exit: number
  vh: number
}

type Callback = (p: Progress) => void

interface Sub {
  el: HTMLElement
  cb: Callback
  visible: boolean
  last: string
}

const subs = new Set<Sub>()
let raf = 0
let observer: IntersectionObserver | null = null
let bound = false

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

function frame() {
  raf = 0
  const vh = window.innerHeight
  const reads: Array<[Sub, DOMRect]> = []
  subs.forEach((s) => { if (s.visible) reads.push([s, s.el.getBoundingClientRect()]) })
  for (const [s, r] of reads) {
    const span = r.height - vh
    const p: Progress = {
      pinned: span > 0 ? clamp(-r.top / span) : clamp((vh - r.top) / (vh + r.height)),
      enter: clamp((vh - r.top) / vh),
      exit: clamp(-(r.bottom - vh) / vh),
      vh,
    }
    const key = `${p.pinned.toFixed(5)}|${p.enter.toFixed(4)}|${p.exit.toFixed(4)}|${vh}`
    if (key === s.last) continue
    s.last = key
    s.cb(p)
  }
}

export function requestFrame() {
  if (!raf && typeof window !== 'undefined') raf = requestAnimationFrame(frame)
}

function bind() {
  if (bound) return
  bound = true
  window.addEventListener('scroll', requestFrame, { passive: true })
  window.addEventListener('resize', requestFrame)
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        subs.forEach((s) => { if (s.el === e.target) s.visible = e.isIntersecting })
      }
      requestFrame()
    },
    { rootMargin: '25% 0px 25% 0px' }
  )
}

export function watchProgress(el: HTMLElement, cb: Callback): () => void {
  bind()
  const sub: Sub = { el, cb, visible: false, last: '' }
  subs.add(sub)
  observer!.observe(el)
  requestFrame()
  return () => {
    subs.delete(sub)
    observer?.unobserve(el)
  }
}

export const range = (v: number, a: number, b: number) => clamp((v - a) / (b - a))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
