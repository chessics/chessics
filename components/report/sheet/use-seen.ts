import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '@/lib/motion'

export function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === 'undefined' || el.getBoundingClientRect().top < innerHeight) return
    el.dataset.wait = ''
    const show = () => {
      watch.disconnect()
      delete el.dataset.wait
      el.dataset.seen = ''
    }
    const watch = new IntersectionObserver(([e]) => { if (e!.isIntersecting) show() }, { threshold: 0.35 })
    watch.observe(el)
    el.addEventListener('focusin', show, { once: true })
    return () => { watch.disconnect(); el.removeEventListener('focusin', show); delete el.dataset.wait }
  }, [])
  return ref
}
