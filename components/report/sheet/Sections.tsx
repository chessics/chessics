'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { foldOthers, type BlunderReport, type PlayedBoard, type Slice } from '@/lib/report/blunder-report'
import { prefersReducedMotion, scrollBehavior } from '@/lib/motion'
import { cellsOf, gameOfKey, lostPiece, NAME, plyOfKey, reviewAt, ROOM, rowsOf, type Look, type MoveColumn, type OpeningRow } from '@/lib/report/sheet'
import Openings from './Openings'
import Moves from './Moves'
import Piece from './Piece'
import Tile from './Tile'
import type { Points } from './use-pointed'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

function useRing(now: string | null) {
  const root = useRef<HTMLDivElement>(null)
  const was = useRef<{ row: Element | null; x: number; y: number } | null>(null)
  useIsoLayoutEffect(() => {
    const ring = root.current?.querySelector<HTMLElement>('.tile-ring')
    const row = ring?.closest('.row-boards') ?? null
    const r = ring?.getBoundingClientRect()
    const box = row?.getBoundingClientRect()
    const at = r && box ? { row, x: r.left - box.left, y: r.top - box.top } : null
    const from = was.current
    was.current = at
    if (!ring || !at || prefersReducedMotion() || typeof ring.animate !== 'function') return
    if (!from || from.row !== at.row) return void ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
    ring.animate([{ transform: `translate(${from.x - at.x}px, ${from.y - at.y}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
  }, [now])
  return root
}

export default function Sections({ report, moves, openings, looks, names, colors, reviewLinks, now, pressed, counted, lit: games, first, points, onSlice, onGames, brief = false }: {
  report: BlunderReport
  moves: { columns: MoveColumn[]; span: number; ticks: { move: number; column: number }[] }
  openings: OpeningRow[]
  looks: ReadonlyMap<string, Look>
  reviewLinks: boolean
  names: ReadonlyMap<string, string | null>
  colors: ReadonlyMap<string, 'white' | 'black'>
  now: string | null
  pressed: Slice | null
  counted: Slice | null
  lit: ReadonlySet<string> | null
  first: ReadonlySet<string> | null
  points: Points
  onSlice: (slice: Slice, at?: number | string) => void
  onGames: () => void
  brief?: boolean
}) {
  const { open, pieces } = report
  const root = useRing(now)
  const idea = open.id !== report.all.id
  const { shown: standing, folded } = foldOthers(report.others)
  const [unfolded, setUnfolded] = useState(() => folded.some((s) => s.id === pressed?.id))
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  const [next, setNext] = useState<string | null>(null)
  useEffect(() => { if (!next) return; const el = root.current?.querySelector<HTMLElement>(`.tile[data-dealt][data-key="${CSS.escape(next)}"]`); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() }) }, [next, root])

  const lit = useMemo(() => (counted ? new Set(counted.keys) : null), [counted])
  const off = (k: string) => (lit && !lit.has(k) ? '' : undefined)

  const words = (s: Slice, link = true) => (
    <div key={s.id} className="row-words">
      <button
        type="button"
        className="row-count"
        aria-pressed={pressed?.id === s.id}
        data-slice={s.id}
        onClick={() => onSlice(s)}
        {...points(s)}
      >
        <b>{s.n}</b> <span>{s.label}</span>
      </button>
      {link && pressed?.id === s.id && <button type="button" className="sheet-link" onClick={onGames}>See the {s.n === 1 ? 'game' : 'games'}</button>}
    </div>
  )

  const row = (s: Slice, r: number, room: number = ROOM.rest, said = false) => {
    const keys = s.keys.filter((k) => report.boards[k])
    const later = s.keys.filter((k) => !report.boards[k] && report.sources[k])
    const large = room === ROOM.lead || s.id === 'checkmate'
    const { shown, more } = opened.has(s.id) ? { shown: keys, more: 0 } : cellsOf(keys, room)
    return (
      <div key={s.id} className="row">
        {!said && words(s)}
        <div className="row-boards" data-large={large ? '' : undefined}>
          {shown.map((k, i) => {
            const board: PlayedBoard = report.boards[k]!
            const who = names.get(gameOfKey(k))
            return (
              <button
                key={k}
                type="button"
                className="tile"
                data-key={k}
                data-off={off(k)}
                data-dealt={i >= room - 1 && opened.has(s.id) ? '' : undefined}
                style={{ '--i': r * 4 + i, '--dealt': i - room + 1 } as CSSProperties}
                aria-current={now === k ? 'true' : undefined}
                aria-label={who ? `${board.label}, against ${who}` : board.label}
                onClick={() => onSlice(s, i)}
              >
                <span className="tile-view"><Tile board={board} look={looks.get(k) ?? null} /></span>
                {now === k && <span className="tile-ring" />}
              </button>
            )
          })}
          {more > 0 && <button type="button" className="row-more" style={{ '--i': r * 4 + shown.length } as CSSProperties} onClick={() => { setOpened(new Set(opened).add(s.id)); setNext(keys[shown.length]!); onSlice(s, shown.length) }}><b>{more + later.length}</b> more</button>}
          {more === 0 && later.map((k, i) => {
            const who = names.get(gameOfKey(k))
            const move = Math.ceil(plyOfKey(k) / 2)
            const cell = { className: 'row-more row-later', 'data-off': off(k), style: { '--i': r * 4 + shown.length + i } as CSSProperties, children: <><span>Move {move}</span>{reviewLinks && <u>Review</u>}</> }
            return reviewLinks
              ? <Link key={k} href={reviewAt(k)} prefetch={false} {...cell} aria-label={`Move ${move}${who ? ` against ${who}` : ''}. Review this game`} />
              : <span key={k} {...cell} />
          })}
        </div>
      </div>
    )
  }

  const head = (id: string, title: string, count: ReactNode = null) => (
    <header>
      <h2 id={id} tabIndex={-1} className="focus-landing">{title}</h2>
      {count}
    </header>
  )
  const status = (s: Slice & { status: string }) => (
    <button type="button" className="sheet-link" {...points(s)} aria-pressed={pressed?.id === s.id} onClick={() => onSlice(s)} data-slice={s.id}>{s.status}</button>
  )

  return (
    <div ref={root} className="sheet-findings">
      {idea && (
        <section aria-labelledby="diagnosis-finding">
          {head('diagnosis-finding', open.label, status(open))}
          <p className="section-line">{open.sentence}{open.pattern && <> <span data-pattern>{open.pattern}</span></>}</p>
          {pieces.length > 0 && (
            <div className="pieces" role="group" aria-label="Which pieces" data-pieces>
              {pieces.map((s) => (
                <div key={s.id}>
                  <div className="piece-squares" aria-hidden="true">
                    {s.keys.map((k) => {
                      const lost = report.boards[k] && lostPiece(report.boards[k]!)
                      const [letter, side] = [s.id.slice(-1), colors.get(gameOfKey(k))]
                      if (!report.boards[k] && side && letter in NAME) return reviewLinks ? <Link key={k} href={reviewAt(k)} prefetch={false} tabIndex={-1} className="piece-square" data-off={off(k)}><Piece name={NAME[letter as keyof typeof NAME]} color={side} /></Link> : <span key={k} className="piece-square" data-off={off(k)}><Piece name={NAME[letter as keyof typeof NAME]} color={side} /></span>
                      return lost && <button key={k} type="button" tabIndex={-1} className="piece-square" data-off={off(k)} data-now={now === k ? '' : undefined} onClick={() => onSlice(s, k)}><Piece name={lost.piece} color={lost.color} /></button>
                    })}
                  </div>
                  <button type="button" className="piece-words" {...points(s)} aria-pressed={pressed?.id === s.id} onClick={() => onSlice(s)} data-slice={s.id}><span>{s.label}</span></button>
                </div>
              ))}
            </div>
          )}
          {open.link && <Link href={open.link.href} className="sheet-link">{open.link.text}</Link>}
          <div className="rows">{rowsOf(report).map((s, i) => row(s, i, ROOM.lead, s.id === open.id))}</div>
        </section>
      )}
      {(report.others.length > 0 || !idea) && (
        <section aria-labelledby="tally-others">
          {head('tally-others', report.othersTitle)}
          {!idea && <p className="section-line">{open.sentence}</p>}
          <div className="rows">{(report.others.length > 0 ? standing : [report.all]).map((s, i) => row(s, i, idea ? ROOM.rest : ROOM.lead))}</div>
          {folded.length > 0 && (
            <>
              <div id="tally-folded" className="rows rows-folded" hidden={!unfolded}>{unfolded && folded.map((s, i) => row(s, standing.length + i, idea ? ROOM.rest : ROOM.lead))}</div>
              <button type="button" className="sheet-link fold" aria-expanded={unfolded} aria-controls="tally-folded" onClick={() => setUnfolded((v) => !v)}>{unfolded ? 'Show less' : `Show ${folded.length} more`}</button>
            </>
          )}
        </section>
      )}
      {!brief && (report.when.length > 0 || report.all.n >= 3) && (
        <section aria-labelledby="tally-when">
          {head('tally-when', 'When it happened', pressed && report.when.some((s) => s.id === pressed.id) ? <button type="button" className="sheet-link" onClick={onGames}>See the games</button> : null)}
          <div className="when">
            {report.when.length > 0 && <div className="when-counts">{report.when.map((s) => words(s, false))}</div>}
            <Moves {...moves} boards={report.boards} names={names} now={now} lit={lit} pressed={pressed?.id ?? null} early={report.when.some((s) => s.id === 'early')} reviewLinks={reviewLinks} onSlice={onSlice} />
          </div>
        </section>
      )}
      {!brief && openings.length > 0 && (
        <section aria-labelledby="tally-openings">
          {head('tally-openings', 'Sudden blunders by opening')}
          <Openings rows={openings} names={names} now={now} lit={games} first={first} points={points} pressed={pressed?.id ?? null} reviewLinks={reviewLinks} onSlice={onSlice} />
        </section>
      )}
    </div>
  )
}
