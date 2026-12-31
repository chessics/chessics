'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { prefersReducedMotion } from '@/lib/motion'
import type { PlayedBoard } from '@/lib/report/blunder-report'
import Pager from './Pager'
import Position, { type Phase } from './Position'
import Words from './Words'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const IN = 'cubic-bezier(0.32, 0.72, 0, 1)'

export default function Dock({ title, board, phase, lost, at, count, some, onStep, onAgain, pressed, onOpen, onClose, ask, onAsk }: {
  title: string
  board: PlayedBoard
  phase: Phase
  lost: string | null
  at: number
  count: number
  some?: boolean
  onStep: (to: number) => void
  onAgain: () => void
  pressed: number
  onOpen: (board: HTMLElement) => void
  onClose: () => void
  ask?: string
  onAsk: () => void
}) {
  const bar = useRef<HTMLElement>(null)
  useIsoLayoutEffect(() => {
    const el = bar.current!
    if (!prefersReducedMotion()) onOpen(el.querySelector<HTMLElement>('.dock-board')!)
    el.style.left = `${document.querySelector('main')?.getBoundingClientRect().left ?? 0}px`
    const page = document.documentElement
    page.style.scrollPaddingBottom = `${el.offsetHeight + 12}px`
    el.animate?.(prefersReducedMotion() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: prefersReducedMotion() ? 160 : 380, easing: IN })
    return () => { page.style.scrollPaddingBottom = '' }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when it opens
  }, [])
  const leaving = useRef<Animation | null>(null)
  const leave = () => {
    const out = prefersReducedMotion() ? null : bar.current?.animate?.([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' })
    if (!out) return onClose()
    leaving.current = out
    out.onfinish = onClose
  }
  useIsoLayoutEffect(() => {
    const out = leaving.current
    leaving.current = null
    if (!out) return
    out.onfinish = () => out.cancel()
    out.reverse()
  }, [pressed])
  const close = useRef(leave)
  useEffect(() => { close.current = leave })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  return createPortal(
    <aside ref={bar} className="dock" aria-label="The board you picked">
      <button type="button" className="dock-board" onClick={onAgain} aria-label="Play it again">
        <Position key={board.key} board={board} phase={phase} lost={lost} />
      </button>
      <div className="dock-words">
        <p className="stage-title">{title}</p>
        <Words board={board} phase={phase} className="dock-caption" />
        <Pager at={at} count={count} some={some} onStep={onStep} />
      </div>
      {ask && <button type="button" className="stage-ask" onClick={onAsk}>{ask}</button>}
      <button type="button" className="pager-step dock-close" aria-label="Close" onClick={leave}>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg>
      </button>
    </aside>,
    document.body,
  )
}
