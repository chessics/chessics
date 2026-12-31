'use client'

import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { prefersReducedMotion } from '@/lib/motion'

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'
const MAX_GLIDE_PX = 640

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function useGlide(list: RefObject<HTMLElement | null>, typed: string) {
  const before = useRef<Map<string, number> | null>(null)
  const wasTyped = useRef(typed)
  const gliding = useRef(new WeakMap<Element, Animation>())
  useIsomorphicLayoutEffect(() => {
    const typing = wasTyped.current !== typed
    wasTyped.current = typed
    const root = list.current
    if (!root) {
      before.current = new Map()
      return
    }
    const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-glide]'))
    const tops = rows.map((el) => el.offsetTop)
    const was = before.current
    before.current = new Map(rows.map((el, i) => [el.dataset.glide as string, tops[i]]))
    if (!was || document.hidden || typeof root.animate !== 'function') return
    if (rows.every((el, i) => was.get(el.dataset.glide as string) === tops[i])) return

    const still = prefersReducedMotion()
    const listTop = root.getBoundingClientRect().top
    const moves = rows.map((el, i) => {
      const running = gliding.current.get(el)
      const offset = running?.playState === 'running' ? new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 : 0
      const from = was.get(el.dataset.glide as string)
      const y = listTop + tops[i]
      const near = (at: number) => at < window.innerHeight && at + el.offsetHeight > 0
      const delta = from === undefined ? null : from + offset - tops[i]
      return { el, running, from, delta, visible: near(y) || (delta !== null && near(y + delta)), top: tops[i] }
    })
    let entering = 0
    for (const { el, running, from, delta, visible, top } of moves) {
      if (from === top && !typing) continue
      running?.cancel()
      if (typing || !visible) continue
      if (delta !== null && Math.abs(delta) <= MAX_GLIDE_PX) {
        if (el.classList.contains('lib-day')) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: EASE })
        else if (!still && delta !== 0) gliding.current.set(el, el.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 280, easing: EASE }))
        continue
      }
      el.animate(
        still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }],
        { duration: still ? 120 : 260, delay: still ? 0 : Math.min(entering++, 10) * 24, easing: EASE, fill: 'backwards' },
      )
    }
  })
}
