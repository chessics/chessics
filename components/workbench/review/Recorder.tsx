'use client'

import { prefersReducedMotion } from '@/lib/motion'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { Color, MoveClassification, Result } from '@/lib/supabase/types'
import {
  TRACK_SOURCE,
  materialTrack,
  moveX,
  plyX,
  positionTrack,
  timeSource,
  timeTrack,
  totalPlies,
  trackArea,
  trackPath,
  tracksSummary,
  type TrackMove,
} from '@/lib/review/recorder/tracks'
import {
  MARKS_SOURCE,
  chainBrackets,
  isUserMark,
  itemName,
  itemSeek,
  recorderItems,
  recorderKey,
  recorderMarks,
  recorderTabStop,
  BRACKET_KEY,
  KEYBOARD_HINT,
  MARK_KEY,
  type BracketChain,
  type SeekKind,
} from '@/lib/review/recorder/marks'
import {
  RECORDER_SEEN_KEY,
  SCAN_EASING,
  markDropDelay,
  parseSeen,
  recorderBootScript,
  scanStopPly,
  scanTimings,
  shouldPlay,
  withSeen,
} from '@/lib/review/recorder/scan'
import type { ClockHeat, MaterialByPly, Track } from '@/lib/review/recorder/types'
import './recorder.css'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface RecorderMove extends TrackMove {
  classification: MoveClassification | null
  fen_before?: string
}

export interface RecorderProps {
  gameId: string
  moves: readonly RecorderMove[]
  pgn: string | null
  userColor: Color | null
  result: Result | null
  chains: readonly BracketChain[]
  material?: MaterialByPly | null
  heat?: ClockHeat | null
  currentPly?: number | null
  onSeek?: (ply: number, kind: SeekKind) => void
  onScanEnd?: (ply: number | null) => void
}

type Phase = 'settled' | 'pending' | 'sweep' | 'rest'

const POSITION_H = 72
const SMALL_H = 32

function markSeen(id: string) {
  try {
    localStorage.setItem(RECORDER_SEEN_KEY, JSON.stringify(withSeen(parseSeen(localStorage.getItem(RECORDER_SEEN_KEY)), id)))
  } catch {  }
}

function readSeen(): string[] {
  try { return parseSeen(localStorage.getItem(RECORDER_SEEN_KEY)) } catch { return [] }
}

export default function Recorder({
  gameId, moves, pgn, userColor, result, chains, material, heat, currentPly = null, onSeek, onScanEnd,
}: RecorderProps) {
  const descId = useId()
  const clipId = useId().replace(/:/g, '')
  const plies = useMemo(() => totalPlies(moves), [moves])
  const position = useMemo(() => positionTrack(moves, userColor), [moves, userColor])
  const time = useMemo(() => timeTrack({ pgn, moves, userColor, heat }), [pgn, moves, userColor, heat])
  const mat = useMemo(() => materialTrack(material, plies, userColor), [material, plies, userColor])
  const marks = useMemo(() => recorderMarks(moves, userColor), [moves, userColor])
  const brackets = useMemo(() => chainBrackets(chains, moves, userColor), [chains, moves, userColor])
  const items = useMemo(() => recorderItems(marks, brackets), [marks, brackets])
  const stop = useMemo(
    () => scanStopPly({ result, userColor, chains, moves, pgn }),
    [result, userColor, chains, moves, pgn],
  )
  const timings = useMemo(() => scanTimings(stop, plies), [stop, plies])

  const [active, setActive] = useState(() => recorderTabStop(items, stop))
  const [phase, setPhase] = useState<Phase>('settled')
  const [fade, setFade] = useState(false)
  const [canReplay, setCanReplay] = useState(false)
  const rootRef = useRef<HTMLElement>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const run = useRef(0)
  const timers = useRef<number[]>([])
  const scanEnd = useRef(onScanEnd)
  scanEnd.current = onScanEnd

  const clearTimers = () => { timers.current.forEach(t => window.clearTimeout(t)); timers.current = [] }

  const play = useCallback(() => {
    const token = ++run.current
    clearTimers()
    const later = (ms: number, fn: () => void) => {
      timers.current.push(window.setTimeout(() => { if (token === run.current) fn() }, ms))
    }
    setPhase('pending')
    later(timings.start, () => setPhase('sweep'))
    later(timings.stopsAt, () => { setPhase('rest'); scanEnd.current?.(stop) })
    later(timings.total, () => {
      setPhase('settled')
      setCanReplay(true)
      markSeen(gameId)
    })
  }, [timings, stop, gameId])

  useIsoLayoutEffect(() => {
    const root = rootRef.current
    if (!position) return
    const reduced = prefersReducedMotion()
    const seen = readSeen()
    if (shouldPlay(seen, gameId, reduced)) play()
    else {
      if (!seen.includes(gameId)) { setFade(true); markSeen(gameId) }
      setCanReplay(!reduced)
      scanEnd.current?.(stop)
    }
    root?.removeAttribute('data-anim')
    return () => { run.current++; clearTimers() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId])

  useEffect(() => { setActive(a => (a >= items.length ? recorderTabStop(items, stop) : a)) }, [items, stop])

  const seek = useCallback((i: number) => {
    const item = items[i]
    if (!item) return
    setActive(i)
    const s = itemSeek(item)
    onSeek?.(s.ply, s.kind)
  }, [items, onSeek])

  const onKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
    const action = recorderKey(e.key, active, items.length)
    if (!action) return
    e.preventDefault()
    e.stopPropagation()
    if ('seek' in action) { seek(active); return }
    setActive(action.move)
    buttons.current[action.move]?.focus()
  }, [active, items.length, seek])

  if (!position) return null

  const kinds: Track['kind'][] = ['position', ...(time ? ['time' as const] : []), ...(mat ? ['material' as const] : [])]
  const playing = phase !== 'settled'
  const shown = phase === 'sweep' || phase === 'rest' || phase === 'settled'
  const dropStyle = (ply: number) =>
    playing && phase !== 'pending' ? { transitionDelay: `${markDropDelay(ply, plies, timings)}ms` } : undefined
  const stopX = stop === null ? 100 : moveX(stop, plies)
  const mid = POSITION_H / 2
  const heated = !!time && time.points.some(p => p.heat !== null)

  return (
    <section
      ref={rootRef}
      className={`rec${fade ? ' rec-fade' : ''}`}
      data-recorder-id={gameId}
      data-phase={phase}
      aria-label="The whole game"
      suppressHydrationWarning
    >
      <div className="rec-head">
        <h2 className="rec-title">The whole game</h2>
        {canReplay && (
          <button type="button" className="rec-replay" aria-disabled={playing || undefined}
            onClick={() => { if (!playing) play() }}>Replay the scan</button>
        )}
      </div>

      <div className="rec-grid">
        <div className="rec-name rec-name-lane" aria-hidden="true">Your slips</div>
        <div className="rec-name rec-name-position" aria-hidden="true">Position<small>you ahead</small><small>you behind</small></div>
        {time && <div className="rec-name" aria-hidden="true">Time<small>your moves</small></div>}
        {mat && <div className="rec-name rec-name-material" aria-hidden="true">Material<small>ahead</small><small>behind</small></div>}
        <div className="rec-name rec-name-lane rec-name-opp" aria-hidden="true">Their slips</div>

        <div
          className="rec-body"
          role="group"
          aria-label="Marks on the game"
          aria-describedby={descId}
          onKeyDown={onKeyDown}
          style={{ gridRow: `1 / span ${kinds.length + 2}` }}
        >
          <p id={descId} className="sr-only">
            {tracksSummary(kinds)}{items.length > 0 ? ` ${KEYBOARD_HINT}` : ''}
          </p>

          <div className="rec-lane rec-lane-user" />
          <div className="rec-track rec-track-position">
            <svg aria-hidden="true" viewBox={`0 0 ${Math.max(1, plies)} ${POSITION_H}`} preserveAspectRatio="none" height={POSITION_H}>
              <defs>
                <clipPath id={`${clipId}-up`}><rect x="0" y="0" width={Math.max(1, plies)} height={mid} /></clipPath>
                <clipPath id={`${clipId}-dn`}><rect x="0" y={mid} width={Math.max(1, plies)} height={mid} /></clipPath>
              </defs>
              <path className="rec-area-up" d={trackArea(position.points, POSITION_H)} clipPath={`url(#${clipId}-up)`} />
              <path className="rec-area-dn" d={trackArea(position.points, POSITION_H)} clipPath={`url(#${clipId}-dn)`} />
              <path className="rec-level" d={`M0 ${mid} H${plies}`} />
              <path className="rec-line" d={trackPath(position.points, POSITION_H)} />
            </svg>
          </div>
          {time && (
            <div className="rec-track rec-track-time">
              <svg aria-hidden="true" viewBox={`0 0 ${Math.max(1, plies)} ${SMALL_H}`} preserveAspectRatio="none" height={SMALL_H}>
                {time.points.map(p => {
                  const h = Math.max(1, p.value * (SMALL_H - 2))
                  return (
                    <rect key={p.ply} className={`rec-bar${p.heat ? ` rec-heat-${p.heat}` : ''}`}
                      x={p.ply - 1.1} width={1.2} y={SMALL_H - h} height={h} />
                  )
                })}
              </svg>
            </div>
          )}
          {mat && (
            <div className="rec-track rec-track-material">
              <svg aria-hidden="true" viewBox={`0 0 ${Math.max(1, plies)} ${SMALL_H}`} preserveAspectRatio="none" height={SMALL_H}>
                <path className="rec-area-mat" d={trackArea(mat.points, SMALL_H, true)} />
                <path className="rec-level" d={`M0 ${SMALL_H / 2} H${plies}`} />
                <path className="rec-line" d={trackPath(mat.points, SMALL_H, true)} />
              </svg>
            </div>
          )}
          <div className="rec-lane rec-lane-opp" />

          <div className="rec-veil" aria-hidden="true">
            <div
              className="rec-cover"
              style={{
                transform: `translateX(${phase === 'pending' ? 0 : stopX}%)`,
                transitionDuration: phase === 'sweep' ? `${timings.sweep}ms` : undefined,
                transitionTimingFunction: phase === 'sweep' ? SCAN_EASING : undefined,
              }}
            />
          </div>

          {marks.filter(isUserMark).map(m => (
            <span key={`h${m.ply}`} className={`rec-hair rec-hair-${m.kind}${shown ? ' rec-in' : ''}`} aria-hidden="true"
              style={{ left: `${moveX(m.ply, plies)}%`, ...dropStyle(m.ply) }} />
          ))}

          <div className="rec-scan-clip" aria-hidden="true">
            <div
              className={`rec-scan${stop === null ? ' rec-scan-nostop' : ''}`}
              style={{
                transform: `translateX(${phase === 'pending' ? 0 : stopX}%)`,
                transitionDuration: phase === 'sweep' ? `${timings.sweep}ms` : undefined,
                transitionTimingFunction: phase === 'sweep' ? SCAN_EASING : undefined,
              }}
            />
          </div>

          {currentPly !== null && currentPly >= 0 && (
            <span className="rec-playhead" aria-hidden="true" style={{ left: `${plyX(currentPly, plies)}%` }} />
          )}

          {items.map((item, i) => {
            const name = itemName(item)
            const common = {
              ref: (el: HTMLButtonElement | null) => { buttons.current[i] = el },
              type: 'button' as const,
              tabIndex: i === active ? 0 : -1,
              'aria-label': name,
              title: name,
              onClick: () => seek(i),
              onFocus: () => setActive(i),
            }
            if (item.type === 'bracket') {
              const left = moveX(item.bracket.rootPly, plies)
              const width = moveX(item.bracket.blunderPly, plies) - left
              return (
                <button key={`b${item.ply}`} {...common}
                  className={`rec-bracket${shown ? ' rec-in' : ''}`}
                  style={{ left: `${left}%`, width: `${width}%`, ...dropStyle(item.ply) }}>
                  <span aria-hidden="true" />
                </button>
              )
            }
            const m = item.mark
            const user = isUserMark(m)
            const x = moveX(m.ply, plies)
            const gap = marks.reduce((least, o) => (o.ply === m.ply || isUserMark(o) !== user ? least : Math.min(least, Math.abs(moveX(o.ply, plies) - x))), 100)
            return (
              <button key={`m${m.ply}`} {...common}
                className={`rec-mark rec-mark-${m.kind}${user ? '' : ' rec-mark-opp'}${shown ? ' rec-in' : ''}`}
                style={{ left: `${x}%`, '--hit': `min(24px, max(12px, ${gap}%))`, ...dropStyle(m.ply) } as React.CSSProperties}>
                <span aria-hidden="true" />
              </button>
            )
          })}
        </div>
      </div>

      <div className="rec-foot">
        <p className="rec-caption">Higher means you were ahead. Red marks are your blunders and mistakes. Taller bars mean longer on a move.</p>
        <ul className="rec-key" aria-label="What the marks mean">
          {MARK_KEY.filter(k => marks.some(m => m.kind === k.kind)).map(k => (
            <li key={k.kind}><span className={`rec-key-swatch rec-key-${k.kind}`} aria-hidden="true"><span /></span>{k.label}</li>
          ))}
          {brackets.length > 0 && <li><span className="rec-key-swatch rec-key-bracket" aria-hidden="true" />{BRACKET_KEY}</li>}
        </ul>
        <details className="rec-source">
          <summary>Source</summary>
          <ul>
            <li>Position: {TRACK_SOURCE.position}</li>
            {time && <li>Time: {timeSource(heated)}</li>}
            {mat && <li>Material: {TRACK_SOURCE.material}</li>}
            <li>Marks: {MARKS_SOURCE}</li>
          </ul>
        </details>
      </div>

      <script dangerouslySetInnerHTML={{ __html: recorderBootScript() }} />
    </section>
  )
}
