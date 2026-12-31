import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { prefersReducedMotion } from '@/lib/motion'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
const places = new WeakMap<Element, number>()

export function useGather(root: RefObject<HTMLElement | null>, pressed: string | null) {
  useIsoLayoutEffect(() => {
    root.current?.querySelectorAll('.strip').forEach((strip) => {
      const squares = Array.from(strip.children) as HTMLElement[]
      const moved = squares.map((el) => {
        const [was, is] = [places.get(el), Number(el.style.order)]
        places.set(el, is)
        return [el, was ?? is, is] as const
      }).filter(([, was, is]) => was !== is)
      if (moved.length === 0 || prefersReducedMotion() || typeof strip.animate !== 'function') return
      const style = getComputedStyle(strip)
      const tracks = style.gridTemplateColumns.split(' ')
      const cols = tracks.length
      const size = parseFloat(tracks[0]!) + parseFloat(style.columnGap)
      const from = moved.map(([el, was, is]) => {
        const [x = 0, y = 0] = getComputedStyle(el).translate.split(' ').map((n) => parseFloat(n) || 0)
        return `${((was % cols) - (is % cols)) * size + x}px ${(Math.floor(was / cols) - Math.floor(is / cols)) * size + y}px`
      })
      moved.forEach(([el], i) => {
        el.getAnimations().forEach((a) => { if (a.id === 'gather') a.cancel() })
        el.animate([{ translate: from[i] }, { translate: '0px 0px' }], { id: 'gather', duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
      })
    })
  }, [pressed, root])
}
