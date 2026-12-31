'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { watchProgress, type Progress } from './progress'

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const q = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(q.matches)
    on()
    q.addEventListener?.('change', on)
    return () => q.removeEventListener?.('change', on)
  }, [])
  return reduced
}

export function useProgress(ref: RefObject<HTMLElement | null>, cb: (p: Progress) => void, enabled = true) {
  const latest = useRef(cb)
  latest.current = cb
  useEffect(() => {
    if (!enabled || !ref.current) return
    return watchProgress(ref.current, (p) => latest.current(p))
  }, [ref, enabled])
}

export function useNear(ref: RefObject<HTMLElement | null>, margin = '120%'): boolean {
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (near || !ref.current) return
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect() }
    }, { rootMargin: `${margin} 0px ${margin} 0px` })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [ref, margin, near])
  return near
}

export function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((es) => setOn(es[es.length - 1].isIntersecting), { rootMargin: '10% 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [ref])
  return on
}

export function useReducedFade(ref: RefObject<HTMLElement | null>, enabled: boolean, selector = '[data-fade]') {
  useEffect(() => {
    if (!enabled || !ref.current || typeof IntersectionObserver === 'undefined') return
    const els = Array.from(ref.current.querySelectorAll<HTMLElement>(selector))
    const io = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue
        const el = e.target as HTMLElement
        el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out', fill: 'both' })
        io.unobserve(el)
      }
    }, { rootMargin: '0px 0px -10% 0px' })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [ref, enabled, selector])
}

export function useStartWhenScrolled(ref: RefObject<HTMLElement | null>, margin = '40%'): boolean {
  const near = useNear(ref, margin)
  const [scrolled, setScrolled] = useState(false)
  const [go, setGo] = useState(false)
  useEffect(() => {
    if (scrolled) return
    if (window.scrollY > 0) { setScrolled(true); return }
    const on = () => setScrolled(true)
    window.addEventListener('scroll', on, { passive: true, once: true })
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    let idleId = 0
    let timer = 0
    const idle = () => {
      timer = window.setTimeout(() => {
        const a = document.activeElement
        if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) { idle(); return }
        if (w.requestIdleCallback) idleId = w.requestIdleCallback(on, { timeout: 4000 })
        else on()
      }, 1200)
    }
    if (document.readyState === 'complete') idle()
    else window.addEventListener('load', idle, { once: true })
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('load', idle)
      window.clearTimeout(timer)
      if (idleId) w.cancelIdleCallback?.(idleId)
    }
  }, [scrolled])
  useEffect(() => {
    if (!near || !scrolled || go) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setGo(true), { timeout: 600 })
      return () => w.cancelIdleCallback?.(id)
    }
    const t = window.setTimeout(() => setGo(true), 120)
    return () => window.clearTimeout(t)
  }, [near, scrolled, go])
  return go
}

export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    setCoarse(window.matchMedia('(pointer: coarse)').matches)
  }, [])
  return coarse
}

export function useMedia(query: string): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const q = window.matchMedia(query)
    const f = () => setOn(q.matches)
    f()
    q.addEventListener?.('change', f)
    return () => q.removeEventListener?.('change', f)
  }, [query])
  return on
}

export const UNPINNED_QUERY = '(max-height: 520px), (max-width: 1100px) and (max-height: 700px), (min-width: 761px) and (max-width: 1100px) and (max-height: 1024px)'

export function tween(ms: number, step: (t: number) => void, done?: () => void): () => void {
  let raf = 0
  const t0 = performance.now()
  const tick = (now: number) => {
    const t = Math.min(1, (now - t0) / ms)
    step(t)
    if (t < 1) raf = requestAnimationFrame(tick)
    else done?.()
  }
  raf = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(raf)
}
