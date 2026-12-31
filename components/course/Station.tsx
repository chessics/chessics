'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import TrainingBoard, { type DrawnArrow } from '@/components/training/TrainingBoard'
import type { BoardShape } from '@/components/workbench/ChessBoard'
import { arrowUci } from '@/lib/training/keyboard-board'
import { keyBelongsToControl } from '@/lib/training/shortcut'
import { onReducedMotion, prefersReducedMotion } from '@/lib/motion'
import { failureMessage } from '@/lib/ratelimit-message'
import { squaresNamed, withLitSquares } from '@/lib/board/squares'
import type { TryPosition } from '@/lib/course/steps'
import { sanOf, type Frame } from '@/lib/course/landing-flow'
import { boardText } from '@/lib/board/board-text'
import { Target, turnPieces, Veil } from './BoardMotion'
import { Board } from './shared'
import '@/components/training/training.css'
import './course.css'
import './landing.css'

const NOT_LOADED = "The answer didn't load. Try again."

export type Side = 'white' | 'black'

export function useWidth(ref: React.RefObject<HTMLDivElement | null>): number | null {
  const [w, setW] = useState<number | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setW(Math.max(240, Math.floor(el.clientWidth)))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

export async function post<T>(url: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify(body) })
    if (!res.ok) return { ok: false, message: failureMessage(res.status, NOT_LOADED) }
    return { ok: true, data: (await res.json()) as T }
  } catch {
    return { ok: false, message: NOT_LOADED }
  }
}

export interface SetSays {
  lead: string
  then?: string
}
export const SetLine = createContext<SetSays | null>(null)

const INTRO_MS = 420
const FIRST_INTRO_MS = 1100

export function DrawStation({
  eyebrow,
  title,
  focusKey,
  fen,
  orientation,
  movingSide,
  lastMove,
  busy = false,
  error = null,
  onCommit,
  showMe,
  hint,
  resetKey = 0,
  level,
  turned,
  target,
  children,
}: {
  eyebrow?: ReactNode
  title: string
  focusKey: string | null
  fen: string
  orientation: 'white' | 'black'
  movingSide: 'white' | 'black'
  lastMove?: TryPosition['lastMove']
  busy?: boolean
  error?: string | null
  onCommit: (uci: string | null) => void
  showMe?: boolean
  hint?: boolean
  resetKey?: number
  turned?: boolean
  level?: 'h1' | 'h2'
  target?: string
  children?: ReactNode
}) {
  const [arrow, setArrow] = useState<DrawnArrow | null>(null)
  const [say, setSay] = useState<string | null>(null)
  const set = useContext(SetLine)
  const wrap = useRef<HTMLDivElement>(null)
  const size = useWidth(wrap)
  const sent = useRef<string | null>(null)
  const onBoard = useRef(false)

  const send = useCallback(
    (uci: string | null) => {
      sent.current = uci
      onCommit(uci)
    },
    [onCommit]
  )

  useEffect(() => {
    setArrow(null)
    setSay(null)
  }, [resetKey, fen])

  useEffect(() => {
    if (size === null || !onBoard.current) return
    setSay(null)
    wrap.current?.querySelector<HTMLElement>('[data-keyboard-board]')?.focus({ preventScroll: true })
  }, [size])

  useEffect(() => {
    if (!arrow || busy || error) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || keyBelongsToControl(e.target)) return
      e.preventDefault()
      send(arrowUci(arrow))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [arrow, busy, error, send])

  const [settled, setSettled] = useState(!turned)
  useEffect(() => {
    if (settled || size === null) return
    let tries = 0
    let frame = requestAnimationFrame(function wait() {
      if ((wrap.current && turnPieces(wrap.current)) || ++tries > 60) return setSettled(true)
      frame = requestAnimationFrame(wait)
    })
    return () => cancelAnimationFrame(frame)
  }, [settled, size])

  const san = arrow ? sanOf(fen, arrow) : null
  const last = lastMove ?? null
  const previous = useMemo(() => last ?? undefined, [last?.fen, last?.from, last?.to]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Station
      eyebrow={eyebrow}
      title={title}
      focusKey={focusKey}
      level={level}
      board={
        <div
          ref={wrap}
          className={`course-stage ls-stage${settled ? '' : ' ls-turning'}${last ? ' ls-new' : ''}`}
          onFocus={e => {
            onBoard.current = e.target.hasAttribute('data-keyboard-board')
          }}
          onBlur={e => {
            if (e.relatedTarget) onBoard.current = false
          }}
        >
          <p className="course-sr">{boardText(fen)}</p>
          <p className="course-sr" aria-live="polite">
            {say ?? (san ? `Pending: ${san}. Press Enter or Commit.` : `${last ? `They played ${last.san}. ` : ''}${movingSide === 'white' ? 'White' : 'Black'} to play.`)}
          </p>
          {size === null ? (
            <div style={{ width: '100%', aspectRatio: '1' }} />
          ) : (
            <TrainingBoard
              key={size}
              fen={fen}
              previousMove={previous}
              orientation={orientation}
              movingSide={movingSide}
              arrows={arrow ? [arrow] : []}
              selected={arrow ? 0 : null}
              onDraw={a => {
                if (!busy && !error) setArrow(a)
              }}
              onSelectArrow={() => undefined}
              size={size}
              onAnnounce={setSay}
              introDelay={set ? FIRST_INTRO_MS : INTRO_MS}
            />
          )}
          {target ? <Target square={target} side={orientation} /> : null}
        </div>
      }
      actions={error ? (
        <ErrorLine message={error} onRetry={() => send(sent.current)} />
      ) : (
        <>
          <button className="course-btn course-btn-primary ls-commit" aria-disabled={!arrow || busy || undefined} onClick={() => arrow && !busy && send(arrowUci(arrow))}>
            Commit{san ? <> <span className="ls-pending" data-testid="pending">{san}</span></> : null}
          </button>
          {showMe && (
            <button className="course-btn" aria-disabled={busy || undefined} onClick={() => !busy && send(null)}>
              Just show me
            </button>
          )}
        </>
      )}
    >
      {set ? <p className="ls-set">{set.lead}</p> : null}
      {set?.then ? <p className="ls-say">{set.then}</p> : null}
      {hint ? <p className="ls-say">Drag a piece to draw your move. It snaps back until you commit.</p> : null}
      {children}
    </Station>
  )
}

const FIRST_MS = 250
const LAND_MS = 420
const LOOK_MS = 1150
const STEP_MS = 650
const SETTLE_MS = 350

export type Stage = 'moving' | 'looking' | 'done'

export function PlayBoard({
  start,
  frames,
  orientation,
  look,
  landed = false,
  shapes = [],
  text = '',
  label,
  onStage,
}: {
  start: Frame
  frames: Frame[]
  orientation: Side
  look?: readonly string[]
  landed?: boolean
  shapes?: BoardShape[]
  text?: string
  label: string
  onStage: (s: Stage) => void
}) {
  const [at, setAt] = useState(() => (prefersReducedMotion() ? frames.length : 0))
  const [stage, setStage] = useState<Stage>('moving')
  const timers = useRef<number[]>([])
  const finished = useRef(false)
  const length = frames.length
  const looks = Boolean(look?.length)
  const latest = useRef(onStage)
  latest.current = onStage
  const reach = useCallback((s: Stage) => {
    setStage(s)
    latest.current(s)
  }, [])

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    timers.current.forEach(t => clearTimeout(t))
    setAt(length)
    reach('done')
  }, [length, reach])

  const play = useCallback(() => {
    if (finished.current || timers.current.length) return
    if (prefersReducedMotion()) return finish()
    let t = FIRST_MS
    const then = (f: () => void, wait: number) => {
      timers.current.push(window.setTimeout(f, t))
      t += wait
    }
    const first = landed ? 0 : 1
    if (first) then(() => setAt(1), looks ? LAND_MS : length > 1 ? STEP_MS : SETTLE_MS)
    if (looks) then(() => reach('looking'), LOOK_MS)
    for (let i = first + 1; i <= length; i++) then(() => setAt(i), i < length ? STEP_MS : SETTLE_MS)
    then(finish, 0)
  }, [finish, reach, length, looks, landed])

  useEffect(() => {
    const t = timers
    const late = window.setTimeout(play, 1500)
    return () => {
      clearTimeout(late)
      t.current.forEach(x => clearTimeout(x))
      t.current = []
    }
  }, [play])

  const done = stage === 'done'
  useEffect(() => {
    if (done) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'Enter' && e.key !== 'Escape') || e.repeat) return
      if (e.key === 'Enter' && keyBelongsToControl(e.target)) return
      e.preventDefault()
      finish()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [done, finish])

  useEffect(() => onReducedMotion(finish), [finish])

  const now = at === 0 ? start : frames[at - 1]
  return (
    <div className="course-stage ls-stage" onClick={done ? undefined : finish}>
      <p className="course-sr">{boardText(now.fen)}</p>
      <Board fen={now.fen} color={orientation} lastMove={now.lastMove} shapes={done ? (withLitSquares(shapes, squaresNamed(text)) as BoardShape[]) : []} label={label} onReady={play} />
      {look?.length ? <Veil lit={look} side={orientation} on={stage === 'looking' && at <= (landed ? 0 : 1)} /> : null}
    </div>
  )
}

export function Track({ label, steps, at, back, within = 1, onGo, shut }: { label: string; steps: readonly string[]; at: number; back: string;  within?: number; onGo?: (i: number) => void;  shut?: { at: number; until: string } }) {
  return (
    <div className="ls-top">
      <Link className="ls-back" href={back} aria-label="Your path">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M10 3 L5 8 L10 13" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <span>Your path</span>
      </Link>
      <ol className="ls-track" aria-label={label}>
        {steps.map((name, i) => (
          <li key={name} aria-current={i === at ? 'step' : undefined} className={i < at ? 'is-done' : undefined} style={{ ['--p' as string]: i < at ? 1 : i > at ? 0 : within }}>
            {onGo && shut?.at !== i ? (
              <button type="button" onClick={() => onGo(i)}>
                <span className="ls-track-label">{name}</span>
              </button>
            ) : (
              <span className="ls-track-label">
                {name}
                {shut?.at === i ? `, ${shut.until}` : null}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="ls-tag">{children}</span>
}

export function Station({
  board,
  children,
  eyebrow,
  title,
  focusKey,
  actions,
  playing = false,
  refocus = false,
  level: Heading = 'h1',
  wide = false,
}: {
  board: ReactNode
  children?: ReactNode
  eyebrow?: ReactNode
  title: string
  focusKey: string | null
  actions?: ReactNode
  playing?: boolean
  refocus?: boolean
  level?: 'h1' | 'h2'
  wide?: boolean
}) {
  const h = useRef<HTMLHeadingElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (focusKey !== null) h.current?.focus({ preventScroll: true })
  }, [focusKey])
  useEffect(() => {
    if (refocus) h.current?.focus({ preventScroll: true })
  }, [refocus])
  useEffect(() => {
    if (playing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented || keyBelongsToControl(e.target)) return
      const main = foot.current?.querySelector<HTMLButtonElement>('[data-main]')
      if (!main) return
      e.preventDefault()
      main.click()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing])
  return (
    <div className={`ls-station${board ? (wide ? ' is-wide' : '') : ' is-wordy'}`}>
      <header className="ls-head">
        <Heading key={focusKey} ref={h} tabIndex={-1} className="ls-in">
          {title}
        </Heading>
        {eyebrow ? <p className="ls-sub">{eyebrow}</p> : null}
      </header>
      {board ? <div className="ls-board">{board}</div> : null}
      <section className="ls-body">{children}</section>
      <div ref={foot} className={`ls-foot course-actions${playing ? ' ls-wait' : ''}`} aria-hidden={playing || undefined}>
        {actions}
      </div>
    </div>
  )
}

const lostFocus = () => !document.activeElement || document.activeElement === document.body

export function ErrorLine({ message, onRetry }: { message: string; onRetry: () => void }) {
  const again = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (lostFocus()) again.current?.focus({ preventScroll: true })
    return () => {
      if (lostFocus()) document.querySelector<HTMLElement>('.ls-head :is(h1, h2)')?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <div className="ls-error" role="alert">
      <p className="course-say">{message}</p>
      <button ref={again} className="course-btn course-btn-primary" onClick={onRetry}>
        Try again
      </button>
    </div>
  )
}
