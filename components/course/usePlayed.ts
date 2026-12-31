'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { BoardShape } from '@/components/workbench/ChessBoard'
import { onReducedMotion, prefersReducedMotion, slideMs } from '@/lib/motion'

export interface PlayFrame {
  fen: string
  lastMove?: { from: string; to: string } | null
  shapes: BoardShape[]
  hold: number
  cut?: boolean
}

export interface Played {
  at: number
  frame: PlayFrame
  over: boolean
  stage: RefObject<HTMLDivElement | null>
  onReady: () => void
  finish: () => void
}

const CUT_MS = 180
const LATE_MS = 1500

export function usePlayed(frames: readonly PlayFrame[], id: string, press = 0): Played {
  const run = `${id}#${press}`
  const last = frames.length - 1
  const [ready, setReady] = useState<string | null>(null)
  const [place, setPlace] = useState({ run: '', at: 0 })
  const at = Math.min(place.run === run ? place.at : ready !== null && prefersReducedMotion() ? last : 0, last)
  const stage = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((i: number) => setPlace({ run, at: i }), [run])
  const finish = useCallback(() => {
    window.clearTimeout(timer.current)
    show(last)
  }, [show, last])

  const drawn = ready === id
  useEffect(() => {
    if (last < 1) return
    if (prefersReducedMotion()) return finish()
    if (!drawn) {
      const late = window.setTimeout(finish, LATE_MS)
      return () => window.clearTimeout(late)
    }
    const step = (i: number) => {
      show(i)
      if (i < last) timer.current = window.setTimeout(() => step(i + 1), frames[i].hold + (i ? slideMs(200) : 0))
    }
    step(0)
    const off = onReducedMotion(finish)
    return () => {
      window.clearTimeout(timer.current)
      off()
    }
  }, [drawn, frames, last, show, finish])

  const over = at === last
  useEffect(() => {
    if (over) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) finish()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [over, finish])

  const cut = frames[at]?.cut && !prefersReducedMotion()
  useEffect(() => {
    if (!cut) return
    const frame = requestAnimationFrame(() => stage.current?.querySelectorAll('piece').forEach(p => p.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: CUT_MS, easing: 'ease-out' })))
    return () => cancelAnimationFrame(frame)
  }, [cut, at])

  const onReady = useCallback(() => setReady(id), [id])
  return { at, frame: frames[at], over, stage, onReady, finish }
}
