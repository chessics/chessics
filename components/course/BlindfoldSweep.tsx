'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { Chess } from 'chess.js'
import StaticBoard from '@/components/landing/scroll/StaticBoard'
import ChessBoard, { type BoardShape } from '@/components/workbench/ChessBoard'
import { boardText } from '@/lib/board/board-text'
import type { SweepItemPublic, SweepResult } from '@/lib/course/sweep'
import type { SweepPeekResponse } from '@/lib/course/sweep-route'
import { onReducedMotion, prefersReducedMotion } from '@/lib/motion'
import './course.css'
import './sweep.css'

export type { SweepItemPublic, SweepResult }

const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const FILES = 'abcdefgh'

export function squareXY(square: string, orientation: 'white' | 'black'): [number, number] {
  const f = FILES.indexOf(square[0])
  const r = Number(square[1]) - 1
  return orientation === 'white' ? [f, 7 - r] : [7 - f, r]
}

export function placeOn(board: string, pieces: Record<string, string>): string {
  const grid: string[][] = board.split('/').map(row => row.replace(/[1-8]/g, d => '.'.repeat(Number(d))).split(''))
  for (const [sq, letter] of Object.entries(pieces)) grid[8 - Number(sq[1])][FILES.indexOf(sq[0])] = letter
  return grid.map(row => row.join('').replace(/\.+/g, m => String(m.length))).join('/')
}

export function nextDisc(from: string, key: string, discs: string[], orientation: 'white' | 'black'): string | null {
  const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  const d = dir[key]
  if (!d) return null
  const [x0, y0] = squareXY(from, orientation)
  let best: string | null = null
  let score = Infinity
  for (const sq of discs) {
    if (sq === from) continue
    const [x, y] = squareXY(sq, orientation)
    const along = (x - x0) * d[0] + (y - y0) * d[1]
    if (along <= 0) continue
    const across = Math.abs((x - x0) * d[1]) + Math.abs((y - y0) * d[0])
    const s = along + 2 * across
    if (s < score || (s === score && best !== null && sq < best)) {
      score = s
      best = sq
    }
  }
  return best
}

export function lineFrames(placement: string, line: ReadonlyArray<{ from: string; to: string }>): string[] {
  let now = placement
  return line.map(({ from, to }) => {
    const piece = pieceOn(now, from)
    const landed = piece === 'P' && to[1] === '8' ? 'Q' : piece === 'p' && to[1] === '1' ? 'q' : piece
    now = placeOn(now, { [from]: '.', [to]: landed })
    return now
  })
}

function pieceOn(placement: string, square: string): string {
  const row = placement.split('/')[8 - Number(square[1])].replace(/[1-8]/g, d => '.'.repeat(Number(d)))
  return row[FILES.indexOf(square[0])]
}

export function takersOf(placement: string, orientation: 'white' | 'black', to: string): string[] | null {
  try {
    const moves = new Chess(`${placement} ${orientation === 'white' ? 'b' : 'w'} - - 0 1`).moves({ verbose: true })
    return Array.from(new Set(moves.filter(m => m.to === to && m.captured).map(m => m.from as string)))
  } catch {
    return null
  }
}

export interface Look {
  square: string
  type: string
  takes: boolean
  peeked: boolean
}

export function looksOf(opened: Record<string, string>, pieces: ReadonlyArray<{ square: string; type: string }>, takers: readonly string[] | null): Look[] {
  if (!takers) return []
  return [
    ...Object.entries(opened).map(([square, type]) => ({ square, type, takes: takers.includes(square), peeked: true })),
    ...pieces.filter(p => takers.includes(p.square) && !opened[p.square]).map(p => ({ square: p.square, type: p.type, takes: true, peeked: false })),
  ]
}

const OPEN_MS = 800
const MOVE_MS = 700
const STAND_MS = 1100
const ARRIVE_MS = 350

type Phase = 'look' | 'pick' | 'done'

export interface BlindfoldSweepProps {
  item: SweepItemPublic
  endpoint: string
  onDone?: (result: SweepResult) => void
  doneLabel?: string
}

export function BlindfoldSweep({ item, endpoint, onDone, doneLabel = 'Next' }: BlindfoldSweepProps) {
  const theirs = item.orientation === 'white' ? (t: string) => t : (t: string) => t.toUpperCase()
  const [x0, y0] = squareXY(item.move.to, item.orientation)
  const [ref, setRef] = useState(item.ref)
  const [peeksLeft, setPeeksLeft] = useState(item.peeks)
  const [opened, setOpened] = useState<Record<string, string>>({})
  const [phase, setPhase] = useState<Phase>('look')
  const [result, setResult] = useState<SweepResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [focusSq, setFocusSq] = useState<string>(item.hidden[0] ?? '')
  const [announce, setAnnounce] = useState('')
  const [arrived, setArrived] = useState(false)
  const [played, setPlayed] = useState<number | null>(0)
  const [replays, setReplays] = useState(0)
  const arriving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const discRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const headingRef = useRef<HTMLHeadingElement>(null)
  const takenRef = useRef<HTMLButtonElement>(null)

  const fen = useMemo(() => {
    if (result) return placeOn(item.board, Object.fromEntries(result.pieces.map(p => [p.square, theirs(p.type)])))
    return placeOn(item.board, Object.fromEntries(Object.entries(opened).map(([sq, t]) => [sq, theirs(t)])))
  }, [item.board, opened, result]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => clearTimeout(arriving.current), [])
  function onBoardReady() {
    if (prefersReducedMotion()) setArrived(true)
    else arriving.current = setTimeout(() => setArrived(true), ARRIVE_MS)
  }

  useEffect(() => {
    if (!result) return
    const n = result.line.length
    if (!n || prefersReducedMotion()) return setPlayed(null)
    setPlayed(0)
    const open = replays ? 200 : OPEN_MS
    const timers = result.line.map((_, i) => setTimeout(() => setPlayed(i + 1), open + i * MOVE_MS))
    timers.push(setTimeout(() => setPlayed(null), open + (n - 1) * MOVE_MS + STAND_MS))
    const stop = () => timers.forEach(clearTimeout)
    const off = onReducedMotion(() => {
      stop()
      setPlayed(null)
    })
    return () => {
      stop()
      off()
    }
  }, [result, replays])

  const frames = useMemo(() => (result ? lineFrames(fen, result.line) : []), [fen, result])
  const onBoard = result
    ? played ? frames[played - 1] : fen
    : arrived ? fen : placeOn(fen, { [item.move.to]: '.', [item.move.from]: pieceOn(fen, item.move.to) })
  const lit = result && played ? result.line[played - 1] : item.move
  const lastMove = useMemo<[string, string] | null>(() => (arrived || result ? [lit.from, lit.to] : null), [arrived, result, lit.from, lit.to])
  const looks = useMemo(() => (result ? looksOf(opened, result.pieces, takersOf(fen, item.orientation, item.move.to)) : []), [result, fen, opened, item])

  const pick = result?.pick && !looks.some(l => result.pick!.includes(` on ${l.square} can't take it`)) ? result.pick : null

  const shapes: BoardShape[] = useMemo(() => {
    if (!result) return []
    const out: BoardShape[] = [{ orig: result.move.to, brush: result.verdict === 'hangs' ? 'mistake' : 'held' }]
    if (played === null) result.line.forEach((m, i) => out.push({ orig: m.from, dest: m.to, brush: i === 0 ? 'unchecked' : 'thread', hilite: i === 0 }))
    return out
  }, [result, played])

  async function post(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; json: unknown }> {
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref, ...body }) })
      return { ok: res.ok, status: res.status, json: await res.json().catch(() => null) }
    } catch {
      return { ok: false, status: 0, json: null }
    }
  }

  async function peek(square: string) {
    if (phase !== 'look' || busy || peeksLeft <= 0 || opened[square]) return
    setBusy(true)
    setError(null)
    const r = await post({ action: 'peek', square })
    setBusy(false)
    if (!r.ok) {
      setError("That peek didn't go through. Try again.")
      return
    }
    const p = r.json as SweepPeekResponse
    setRef(p.ref)
    setPeeksLeft(p.peeksLeft)
    setOpened(o => ({ ...o, [p.square]: p.type }))
    setAnnounce(`${capital(NAMES[p.type])} on ${p.square}. ${peekWords(p.peeksLeft)}.`)
  }

  async function answer(body: { answer: 'safe' } | { answer: 'taken'; capturer: string }) {
    if (busy) return
    setBusy(true)
    setError(null)
    const r = await post({ action: 'answer', ...body })
    setBusy(false)
    if (!r.ok) {
      setError("The answer didn't go through. Try again.")
      return
    }
    flushSync(() => {
      setResult(r.json as SweepResult)
      setPhase('done')
    })
    headingRef.current?.focus()
  }

  function startPick() {
    if (busy) return
    setPhase('pick')
    discRefs.current[focusSq]?.focus()
  }
  function backToLook() {
    if (busy) return
    flushSync(() => setPhase('look'))
    takenRef.current?.focus({ preventScroll: true })
  }

  function onDisc(square: string) {
    if (phase === 'look') void peek(square)
    else if (phase === 'pick') void answer({ answer: 'taken', capturer: square })
  }

  function onDiscKey(e: KeyboardEvent<HTMLButtonElement>, square: string) {
    const next = nextDisc(square, e.key, item.hidden, item.orientation)
    if (e.key.startsWith('Arrow')) e.preventDefault()
    if (!next) return
    setFocusSq(next)
    discRefs.current[next]?.focus()
  }

  const hidden = item.hidden.length - Object.keys(opened).length
  const yours = `${item.piece} on ${item.move.to}`
  const peeked = Object.entries(opened)
  const last = peeked[peeked.length - 1]
  const took = item.took ? ` and took a ${item.took}` : ''
  const unavailable = (sq: string) => busy || Boolean(result) || (phase === 'look' && (Boolean(opened[sq]) || peeksLeft <= 0))
  const discLabel = (sq: string) => {
    const seen = opened[sq] ? `${capital(NAMES[opened[sq]])} on ${sq}` : `Hidden piece on ${sq}`
    if (phase === 'pick') return `${seen}: this one wins it`
    return opened[sq] ? seen : peeksLeft > 0 ? `${seen}, peek` : `${seen}, no peeks left`
  }

  return (
    <div className={`sweep${phase === 'pick' ? ' is-picking' : ''}`}>
      <div className="sweep-stage">
        <div className="course-board course-board-lift" role="img" aria-label={`Board after your ${yours}`}>
          <ChessBoard fen={onBoard} orientation={item.orientation} size="100%" shapes={shapes} lastMove={lastMove} onReady={onBoardReady} viewOnly />
        </div>
        {arrived && !result ? <i className="sweep-target" aria-hidden="true" style={{ left: `${x0 * 12.5}%`, top: `${y0 * 12.5}%` }} /> : null}
        <div className={`sweep-discs${result ? ' is-over' : ''}`} role="group" aria-label="Their hidden pieces" aria-hidden={result ? true : undefined}>
          {item.hidden.map(sq => {
            const [x, y] = squareXY(sq, item.orientation)
            const open = Boolean(opened[sq] || result)
            const inert = unavailable(sq)
            return (
              <button
                key={sq}
                ref={el => {
                  discRefs.current[sq] = el
                }}
                type="button"
                className={`sweep-disc${open ? ' is-open' : ''}`}
                style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%`, ['--far' as string]: Math.max(Math.abs(x - x0), Math.abs(y - y0)) }}
                tabIndex={!result && sq === focusSq ? 0 : -1}
                aria-label={discLabel(sq)}
                aria-disabled={inert || undefined}
                data-square={sq}
                onClick={() => !inert && onDisc(sq)}
                onFocus={() => setFocusSq(sq)}
                onKeyDown={e => onDiscKey(e, sq)}
              >
                <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                  <circle className="sweep-face" cx="50" cy="50" r="40" />
                  <circle className="sweep-ring" cx="50" cy="50" r="29" />
                </svg>
              </button>
            )
          })}
        </div>
      </div>

      <section className="sweep-panel" aria-labelledby={`sweep-q-${item.move.to}`}>
        <h2 ref={headingRef} tabIndex={-1} className="sweep-q" id={`sweep-q-${item.move.to}`} data-verdict={result?.verdict}>
          {result ? (result.verdict === 'hangs' ? `They could win your ${item.piece}.` : `Your ${item.piece} was safe.`) : phase === 'pick' ? `Which piece wins your ${item.piece}?` : `Is your ${yours} safe?`}
        </h2>
        <p className="sweep-move">{!result && phase === 'look' ? `You moved it there from ${item.move.from}${took}.` : `You moved your ${item.piece} to ${item.move.to}${took}.`}</p>

        <p className="course-sr">
          {boardText(fen)}
          {!result && ` ${hidden} ${hidden === 1 ? 'piece' : 'pieces'} still hidden.`}
        </p>

        {!result && (
          <>
            <p className="sweep-hint">
              {phase === 'pick'
                ? 'Tap it on the board, covered or not.'
                : last
                  ? `Can the ${NAMES[last[1]]} on ${last[0]} take on ${item.move.to}?`
                  : `Their pieces are covered. Tap up to ${item.peeks === 3 ? 'three' : item.peeks} to see what they are, then answer.`}
            </p>
            <div className="sweep-peeks">
              <p>{peekWords(peeksLeft)}</p>
              <ol aria-hidden="true">
                {Array.from({ length: item.peeks }, (_, i) => (
                  <li key={i} className={peeked[i] ? undefined : 'is-left'}>
                    {peeked[i] ? <span>{`${capital(NAMES[peeked[i][1]])} on ${peeked[i][0]}`}</span> : null}
                  </li>
                ))}
              </ol>
            </div>
            <details className="sweep-by-square">
              <summary>{phase === 'pick' ? 'Pick by square' : 'Peek by square'}</summary>
              <div>
                {item.hidden.map(sq => (
                  <button key={sq} type="button" className="course-btn" aria-label={discLabel(sq)}
                    aria-disabled={unavailable(sq) || undefined} onClick={() => !unavailable(sq) && onDisc(sq)}>
                    {sq}
                  </button>
                ))}
              </div>
            </details>
          </>
        )}

        {result && (
          <div className="sweep-result">
            <p className="sweep-sentence">{result.sentence}</p>
            {!result.correct && (
              <p className="sweep-said">{result.said}{pick ? ` ${pick}` : ''}</p>
            )}
            {looks.length > 0 && (
              <ul className="sweep-looks">
                {looks.map(l => (
                  <li key={l.square} className={l.takes ? 'is-taker' : undefined}>
                    <span>
                      {`${capital(NAMES[l.type])} on ${l.square}`}
                      <small>{l.peeked ? 'You peeked' : 'Not peeked at'}</small>
                    </span>
                    <span>{`${l.takes ? 'Can' : 'Can’t'} take on ${item.move.to}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {error && (
          <p className="sweep-error" role="alert">
            {error}
          </p>
        )}
        <p className="course-sr" aria-live="polite">
          {announce}
        </p>

        <div className="sweep-foot">
          {result ? (
            <>
              <button type="button" className="course-btn course-btn-primary" data-main onClick={() => onDone?.(result)}>
                {doneLabel}
              </button>
              {result.line.length > 0 && (
                <button type="button" className="course-btn course-btn-quiet sweep-again" aria-disabled={played !== null || undefined} onClick={() => played === null && setReplays(n => n + 1)}>
                  Play it again
                </button>
              )}
            </>
          ) : phase === 'pick' ? (
            <button type="button" className="course-btn" aria-disabled={busy || undefined} onClick={backToLook}>
              Back
            </button>
          ) : (
            <>
              <button type="button" className="course-btn" aria-disabled={busy || undefined} onClick={() => void answer({ answer: 'safe' })}>
                Safe
              </button>
              <button ref={takenRef} type="button" className="course-btn" aria-disabled={busy || undefined} onClick={startPick}>
                They can win it
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  )
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const peekWords = (n: number) => (n === 0 ? 'No peeks left' : n === 1 ? '1 peek left' : `${n} peeks left`)

export interface BlindfoldSweepSetProps {
  items: SweepItemPublic[]
  endpoint: string
  back?: string
}

export function BlindfoldSweepSet({ items, endpoint, back = '/course' }: BlindfoldSweepSetProps) {
  const [at, setAt] = useState(0)
  const [results, setResults] = useState<SweepResult[]>([])
  const setRef = useRef<HTMLDivElement>(null)
  const done = at >= items.length

  function advance(result: SweepResult) {
    flushSync(() => {
      setResults(rs => [...rs, result])
      setAt(a => a + 1)
    })
    const heading = setRef.current?.querySelector<HTMLElement>('.sweep-q')
    heading?.focus({ preventScroll: true })
    setRef.current?.scrollIntoView({ block: 'start' })
    heading?.scrollIntoView({ block: 'nearest' })
  }

  if (!items.length) {
    return <p className="sweep-sentence">There aren&apos;t enough of your moves for a sweep yet.</p>
  }

  return (
    <div ref={setRef} className="sweep-set">
      <div className="sweep-top">
        <Link className="sweep-back" href={back}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M11 4 6 9l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          <span>Your path</span>
        </Link>
        <ol className="sweep-ticks" aria-hidden="true">
          {items.map((_, i) => (
            <li key={i} className={i < at ? 'is-done' : i === at ? 'is-now' : undefined} />
          ))}
        </ol>
      </div>
      {!done ? (
        <BlindfoldSweep
          key={items[at].ref}
          item={items[at]}
          endpoint={endpoint}
          doneLabel={at === items.length - 1 ? 'Finish' : 'Next board'}
          onDone={advance}
        />
      ) : (
        <section className="sweep-summary">
          <h2 tabIndex={-1} className="sweep-q">
            Your moves, uncovered
          </h2>
          <p className="sweep-move">The pieces worth a peek are the ones that can take where you landed.</p>
          <SweepList items={items} results={results} />
          <div className="sweep-foot">
            <Link className="course-btn course-btn-primary" data-main href={back}>
              Back to your path
            </Link>
          </div>
        </section>
      )}
    </div>
  )
}

export function SweepList({ items, results }: { items: readonly SweepItemPublic[]; results: readonly SweepResult[] }) {
  return (
    <ol className="sweep-list">
      {results.map((r, i) => {
        const item = items[i]
        const [x, y] = squareXY(r.move.to, item.orientation)
        const pieces = Object.fromEntries(r.pieces.map(p => [p.square, item.orientation === 'white' ? p.type : p.type.toUpperCase()]))
        return (
          <li key={i}>
            <div className="sweep-mini">
              <StaticBoard
                fen={placeOn(item.board, pieces)}
                orientation={item.orientation}
                label={`Your ${item.piece} on ${r.move.to}, every piece uncovered`}
                className="[&_[data-arrow]_path]:stroke-current [&_[data-arrow]_polygon]:fill-current"
                arrows={r.line.slice(0, 1).map(m => ({ ...m, kind: 'played' }))}
              />
              <i className={r.verdict === 'hangs' ? 'is-hangs' : 'is-safe'} aria-hidden="true" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }} />
            </div>
            <p>
              {r.sentence}
              {!r.correct && <span className="course-muted">{` ${r.said}`}</span>}
            </p>
          </li>
        )
      })}
    </ol>
  )
}
