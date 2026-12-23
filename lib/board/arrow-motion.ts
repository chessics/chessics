import { prefersReducedMotion } from '@/lib/motion'

export type ArrowEntrance = 'draw' | 'ink'

export interface EnteringArrow {
  orig: string
  dest?: string
  enter?: ArrowEntrance
  wait?: number
}

const PENCIL = '#f3ede2'

export function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

export function lineEnd(from: number, to: number, t: number): number {
  return from + (to - from) * (0.12 + 0.88 * easeOut(Math.max(0, Math.min(1, t))))
}

export function enterArrows(
  root: HTMLElement,
  arrows: readonly EnteringArrow[],
  { duration = 320, stagger = 260, delay = 0 }: { duration?: number; stagger?: number; delay?: number } = {}
): () => void {
  const entering = arrows.filter(a => a.enter && a.dest).sort((a, b) => Number(b.enter === 'ink') - Number(a.enter === 'ink'))
  if (!entering.length || prefersReducedMotion()) return () => {}

  const runs = entering.flatMap((a, i) => {
    const group = Array.from(root.querySelectorAll('.cg-shapes g[cgHash]')).find(g =>
      `,${g.getAttribute('cgHash')},`.includes(`,${a.orig},${a.dest},`)
    )
    const lines = group ? Array.from(group.querySelectorAll('line')) : []
    if (!group || !lines.length) return []
    const main = lines[lines.length - 1]
    let under: Element | null = null
    if (a.enter === 'ink') {
      under = main.cloneNode() as Element
      under.setAttribute('stroke', PENCIL)
      under.setAttribute('opacity', '0.9')
      under.removeAttribute('marker-end')
      group.parentNode?.insertBefore(under, group)
    }
    const ends = lines.map(el => ({
      el,
      x1: Number(el.getAttribute('x1')),
      y1: Number(el.getAttribute('y1')),
      x2: Number(el.getAttribute('x2')),
      y2: Number(el.getAttribute('y2')),
    }))
    return [{ group: group as SVGGElement, under, ends, start: delay + (a.wait ?? 0) + i * stagger }]
  })
  if (!runs.length) return () => {}

  const place = (run: (typeof runs)[number], t: number) => {
    run.group.style.visibility = t <= 0 ? 'hidden' : ''
    for (const e of run.ends) {
      e.el.setAttribute('x2', String(t >= 1 ? e.x2 : lineEnd(e.x1, e.x2, t)))
      e.el.setAttribute('y2', String(t >= 1 ? e.y2 : lineEnd(e.y1, e.y2, t)))
    }
    if (t >= 1) run.under?.remove()
  }

  runs.forEach(r => place(r, 0))
  const began = performance.now()
  let frame = requestAnimationFrame(function tick(now) {
    let open = false
    for (const r of runs) {
      const t = (now - began - r.start) / duration
      place(r, t)
      if (t < 1) open = true
    }
    if (open) frame = requestAnimationFrame(tick)
  })
  return () => {
    cancelAnimationFrame(frame)
    runs.forEach(r => place(r, 1))
  }
}

export function shorterLast<T extends { from: string; to: string }>(arrows: readonly T[]): T[] {
  const out = [...arrows]
  const step = (a: T) => [a.to.charCodeAt(0) - a.from.charCodeAt(0), a.to.charCodeAt(1) - a.from.charCodeAt(1)]
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const [ax, ay] = step(out[i])
      const [bx, by] = step(out[j])
      const along = out[i].from === out[j].from && ax * by === ay * bx && ax * bx + ay * by > 0
      if (along && Math.hypot(ax, ay) < Math.hypot(bx, by)) [out[i], out[j]] = [out[j], out[i]]
    }
  }
  return out
}
