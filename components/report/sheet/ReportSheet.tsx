'use client'

import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { inPlayOrder, uniqueStripGames } from '@/lib/report/game-strip'
import { sliceById, type BlunderReport, type PlayedBoard, type Slice } from '@/lib/report/blunder-report'
import { endings, headlineKeys, inRowOrder, keyByGame, gameOfKey, plyOfKey, lookOf, markedSquare, moveColumns, openingRows, wonAnyway, wonClean } from '@/lib/report/sheet'
import { scrollBehavior } from '@/lib/motion'
import { trainReportHref } from '@/lib/training/report-scope'
import type { Mine } from '@/components/report/guest/AskBoard'
import type { ReportGame } from '@/components/report/ReportView'
import Dock from './Dock'
import { bring, FLY_MS } from './fly'
import Headline from './Headline'
import Ledger from './Ledger'
import type { Phase } from './Position'
import Sections from './Sections'
import Stage, { type StageAsk } from './Stage'
import Strip from './Strip'
import { useGather } from './use-gather'
import { usePointed } from './use-pointed'
import './sheet.css'

export interface GuestSlots {
  action: (key: string | null) => ReactNode
  better: (Omit<StageAsk, 'go' | 'onDrawn' | 'offer'> & { offer: (key: string) => ReactNode; go: (key: string, mine: Mine | null) => void; onDrawn: (key: string, mine: Mine | null) => void }) | null
  onReview: ((gameId: string, ply: number | null) => void) | null
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const sliceBoards = (slice: Slice, report: BlunderReport) =>
  (slice.id === report.open.id && report.headline.kind !== 'one' ? inRowOrder(slice.keys, report) : slice.keys).filter((k) => report.boards[k])

const startSlice = (report: BlunderReport, key: string | null) =>
  key && !report.open.keys.includes(key) ? [...report.others, report.all].find((s) => s.keys.includes(key)) ?? null : null

const ARRIVE_MS = 1100

export default function ReportSheet({ id, meta, headline, line, tail, report, games, opened, from, reviewLinks, facts, after, guest, action }: {
  id: string
  meta: ReactNode
  headline: string | null
  line?: string | null
  tail: string | null
  report: BlunderReport
  games: ReportGame[]
  opened?: string
  from?: string | null
  reviewLinks: boolean
  facts: ReactNode
  after?: ReactNode
  guest?: GuestSlots
  action?: { href: string; text: string }
}) {
  const asked = opened ? sliceById(report, opened) : startSlice(report, from ?? null)
  const [pressed, setPressed] = useState<Slice | null>(asked && asked.id !== report.open.id ? asked : null)
  const [at, setAt] = useState(() => (from ? Math.max(0, sliceBoards(asked ?? report.open, report).indexOf(from)) : 0))
  const [byWords, setByWords] = useState(false)
  const [again, setAgain] = useState(0)
  const [docked, setDocked] = useState(false)
  const [landing, setLanding] = useState(0)
  const [phase, setPhase] = useState<Phase>('before')
  const [asks, setAsks] = useState(0)
  const wood = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)

  const [over, points, unpoint] = usePointed()

  const ordered = useMemo(() => inPlayOrder(uniqueStripGames(games)), [games])
  const newest = useMemo(() => [...ordered].reverse(), [ordered])
  const own = useMemo(() => headlineKeys(report), [report])
  const keys = useMemo(() => {
    const drawn = (list: Iterable<string>) => Array.from(list).filter((k) => report.boards[k]).map((k) => [gameOfKey(k), k] as const)
    return new Map([...Array.from(keyByGame(report)), ...drawn(own.values()), ...(pressed?.keys ?? []).map((k) => [gameOfKey(k), k] as const)])
  }, [report, own, pressed])
  const boards = useMemo(() => new Map(Array.from(keys).flatMap(([game, k]) => (report.boards[k] ? [[game, report.boards[k]!] as [string, PlayedBoard]] : []))), [keys, report])
  const hanging = useMemo(() => new Set([report.open, ...report.others].find((s) => s.id === 'hanging')?.keys ?? []), [report])
  const looks = useMemo(() => new Map(Object.entries(report.boards).map(([k, b]) => [k, lookOf(b, hanging.has(k))] as const)), [hanging, report])
  const looksByGame = useMemo(() => new Map(Array.from(keys).flatMap(([game, k]) => (looks.has(k) ? [[game, looks.get(k)!] as const] : []))), [keys, looks])
  const names = useMemo(() => new Map(games.map((g) => [g.id, g.opponent] as const)), [games])
  const colors = useMemo(() => new Map(games.flatMap((g) => (g.color ? [[g.id, g.color] as const] : []))), [games])
  const plies = useMemo(() => new Map(Array.from(keys, ([game, k]) => [game, plyOfKey(k)])), [keys])
  const moves = useMemo(() => moveColumns(report, new Set(ordered.map((g) => g.id))), [report, ordered])
  const openings = useMemo(() => openingRows(report, ordered), [report, ordered])
  const ended = useMemo(() => endings(report, ordered), [report, ordered])
  const won = useMemo(() => ended && wonAnyway(ended.made), [ended])
  const clean = useMemo(() => ended && wonClean(ended.clean), [ended])
  const gamesOf = useCallback((slice: Slice | null) => slice && new Set(clean && slice.id === clean.slice.id ? clean.games : slice.keys.map(gameOfKey)), [clean])
  const lit = useMemo(() => gamesOf(pressed), [gamesOf, pressed])
  const pointed = useMemo(() => gamesOf(over), [gamesOf, over])
  useGather(root, pressed?.id ?? null)
  const boardsOf = (slice: Slice) => sliceBoards(slice, report)
  const run = pressed && boardsOf(pressed).length > 0 ? pressed : report.open
  const playable = boardsOf(run)
  const place = Math.min(at, playable.length - 1)
  const key = playable[place] ?? null
  const lost = key ? markedSquare(report.boards[key]!, hanging.has(key)) : null

  useEffect(() => {
    const bar = docked ? document.querySelector<HTMLElement>('.dock') : null
    if (bar && !opener.current?.isConnected) opener.current = document.activeElement as HTMLElement | null
    const el = opener.current
    if (!bar || !el || el === document.body) return
    const over = el.getBoundingClientRect().bottom + 12 - (innerHeight - bar.offsetHeight)
    if (over > 0) window.scrollBy({ top: over, behavior: scrollBehavior() })
  }, [docked])

  useEffect(() => {
    if (!docked || !stage.current || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver(([e]) => { if (e!.isIntersecting) setDocked(false) }, { rootMargin: '-56px 0px 0px', threshold: 0.6 })
    watch.observe(stage.current)
    return () => watch.disconnect()
  }, [docked])
  const outOfSight = () => {
    const box = wood.current?.getBoundingClientRect()
    return !!box && !matchMedia('(min-width: 1024px)').matches && box.bottom < box.height * 0.6 + 56
  }
  const held = useRef<{ el: Element; top: number } | null>(null)
  useIsoLayoutEffect(() => {
    const h = held.current
    held.current = null
    if (!h?.el.isConnected) return
    const by = h.el.getBoundingClientRect().top - h.top
    if (Math.abs(by) >= 1) window.scrollBy({ top: by, behavior: 'instant' })
  })

  const fly = (k: string, to: HTMLElement | null) => {
    const el = held.current?.el ?? opener.current
    const inSight = (x: Element) => { const b = x.getBoundingClientRect(); return b.bottom > 56 && b.top < innerHeight }
    const own = el?.matches('.tile, .mark, .strip > *, .piece-square') ? el : null
    const tiles = Array.from(root.current?.querySelectorAll(`.tile[data-key="${CSS.escape(k)}"]`) ?? [])
    const from = own ?? tiles.find(inSight) ?? null
    return bring(from, to, report.boards[k]!, from?.matches('.tile') ? looks.get(k)?.crop ?? null : null)
  }
  const dockBoard = () => document.querySelector<HTMLElement>('.dock-board')
  const come = (slice: Slice, to: number, dock: boolean) => {
    const k = boardsOf(slice)[to]
    if (!k) return
    if (dock && !dockBoard()) setLanding(FLY_MS)
    else setLanding(fly(k, dock ? dockBoard() : wood.current))
  }
  const stepTo = (to: number) => {
    const k = playable[to]
    if (k) setLanding(bring(null, docked ? dockBoard() : wood.current, report.boards[k]!, null))
    setAt(to)
  }
  const letGo = () => {
    if (run.id !== report.open.id || place > 0) bring(null, wood.current, report.boards[boardsOf(report.open)[0]!]!, null)
    setLanding(0)
    setPressed(null)
    setAt(0)
    setByWords(false)
    setDocked(false)
  }
  const release = useRef(letGo)
  useEffect(() => { release.current = () => { unpoint(); letGo() } })
  useEffect(() => {
    if (!pressed || docked) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) release.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [pressed, docked])
  const replay = () => { setLanding(0); setAgain((n) => n + 1) }
  const press = (slice: Slice, which?: number | string) => {
    if (boardsOf(slice).length === 0) return pressClean(slice)
    if (which === undefined && byWords && pressed?.id === slice.id) return letGo()
    const list = boardsOf(slice)
    const to = typeof which === 'string' ? Math.max(0, list.indexOf(which)) : which ?? (list[0] === key && list.length > 1 ? 1 : 0)
    const dock = docked || outOfSight()
    come(slice, to, dock)
    setPressed(slice)
    setAt(to)
    setAgain((n) => n + 1)
    setByWords(which === undefined)
    if (dock) opener.current = (held.current?.el ?? null) as HTMLElement | null
    setDocked(dock)
  }
  const toGames = () => {
    setDocked(false)
    const h = document.getElementById('games-in-batch')
    h?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
    h?.focus({ preventScroll: true })
  }
  const pressClean = (slice: Slice) => {
    if (pressed?.id === slice.id) return letGo()
    letGo()
    setPressed(slice)
    setByWords(true)
    toGames()
  }

  return (
    <div ref={root} className="sheet" data-report={id} data-finding={run.id} onMouseDown={(e) => { if ((e.target as Element).closest('button[tabindex="-1"]:not(.mark)')) e.preventDefault() }} onClickCapture={(e) => { const el = (e.target as Element).closest('button'); held.current = el && { el, top: el.getBoundingClientRect().top } }}>
      <div className="sheet-head">
        {meta}
        {headline && <Headline text={headline} pressed={pressed?.id === report.open.id} onPress={() => press(report.open)} slice={report.open.id} points={points(report.open)} />}
        {line && <p className="sheet-line" data-headline-line>{line}</p>}
        <Strip games={ordered} keys={own} ended={ended} won={won} clean={clean?.slice} pressed={pressed?.id ?? null} now={key} first={lit} lit={pointed ?? lit} points={points} reviewLinks={reviewLinks} onGame={(k) => (report.boards[k] ? press(report.open, k) : toGames())} onSlice={press} onClean={pressClean} />
        {tail && <p className="sheet-tail">{tail}</p>}
        <div className="sheet-actions">
          {guest ? guest.action(key) : action ? <Link href={action.href} className="editorial-action">{action.text}</Link> : <Link href={trainReportHref(id)} className="editorial-action">Train positions from this report</Link>}
        </div>
      </div>

      <div ref={stage} className="sheet-stage">
        <Stage
          ref={wood}
          title={run.label}
          board={key ? report.boards[key]! : null}
          source={key ? report.sources[key]! : null}
          at={place}
          count={playable.length} some={playable.length < run.n}
          again={again}
          reviewLinks={reviewLinks}
          cameFor={!!from && key === from}
          onStep={stepTo}
          onAgain={replay}
          delay={ARRIVE_MS}
          lost={lost}
          landing={landing}
          onPhase={setPhase}
          askNow={asks}
          better={guest?.better && key ? { ...guest.better, offer: guest.better.offer(key), go: (mine) => guest.better!.go(key, mine), onDrawn: (mine) => guest.better!.onDrawn(key, mine) } : undefined}
        />
      </div>

      <Sections brief={!!guest} report={report} moves={moves} openings={openings} looks={looks} reviewLinks={reviewLinks} names={names} colors={colors} now={key} pressed={pressed} counted={over ?? pressed} lit={pointed ?? lit} first={lit} points={points} onSlice={press} onGames={toGames} />

      <div className="sheet-rest">
        {!guest && !action && <Link href={trainReportHref(id)} className="editorial-action sheet-end">Train positions from this report</Link>}
        {action && <Link href={action.href} className="editorial-action sheet-end">{action.text}</Link>}
        <Ledger
          key={pressed?.id ?? 'all'}
          games={newest}
          boards={boards}
          plies={plies}
          slice={pressed && lit ? { ...pressed, gameIds: lit } : null}
          onAll={() => { letGo(); requestAnimationFrame(() => document.getElementById('games-in-batch')?.focus({ preventScroll: true })) }}
          looks={looksByGame}
          reviewLinks={reviewLinks}
          facts={facts}
          onReview={guest?.onReview ?? undefined}
        />
        {after}
      </div>
      {docked && key && (
        <Dock ask={guest?.better?.ask} onAsk={() => { setDocked(false); setAsks((n) => n + 1) }} title={run.label} board={report.boards[key]!} phase={phase} lost={lost} onAgain={replay} pressed={again} onOpen={(el) => { fly(key, el) }} at={place} count={playable.length} some={playable.length < run.n} onStep={stepTo} onClose={() => { letGo(); opener.current?.focus({ preventScroll: true }) }} />
      )}
    </div>
  )
}
