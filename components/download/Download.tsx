'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { GuestName } from '@/components/landing/guest-name'
import landing from '@/components/landing/landing.module.css'
import { PgnFile, size } from '@/lib/download/file'
import { KINDS, type Kind, type Mark, type Progress, type Saved } from '@/lib/download/read'
import { arrange, asTheyCame, bed, expected, maker, misfits, share, type Bed } from '@/lib/download/wall'
import knight from '@/lib/download/knight.json'
import { busiest, counted, ending, kindName, left, missing, mostInADay, otherSite, report, trouble } from '@/lib/download/words'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'
import { SITE_NAMES, type Problem, type Site } from '@/lib/insights/read'
import { prefersReducedMotion } from '@/lib/motion'
import { ACROSS, tiles, type Shown } from './example'
import Next from './Next'
import type { Room, Turn, Wall } from './wall'
import s from './download.module.css'

const LARGE = 264
const WORTH = 12
const AT_ONCE: Turn = { wave: 0, from: 'lamp' }
const SILVER = 1450
const SITES: [Site, string][] = [['chess.com', 'Chess.com'], ['lichess', 'Lichess']]
const say = (n: number) => n.toLocaleString('en-US')
const games = (n: number) => `${say(n)} ${n === 1 ? 'game' : 'games'}`
const month = (at: number) => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(at)
const short = (at: number) => new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(at)
const yearOf = (at: number) => new Date(at).getFullYear()
interface Pile { name: string; site: Site; games: Saved[]; file: PgnFile; next: Mark | undefined; without: number }
interface Reading { count: number; oldest: number | null; progress: Progress;  left: string }
interface Result { pile: Pile; stopped: Problem | 'asked' | null }
interface Glass { i: number; left: number; top: number; size: number; pinned: boolean;  beside: number | null }
type Trouble = ReturnType<typeof trouble> & { site: Site; name: string }

const canShow = () => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } }
const save = (blob: Blob, name: string) => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

function Count({ to }: { to: number }) {
  const el = useRef<HTMLSpanElement>(null), at = useRef(to)
  useEffect(() => {
    if (prefersReducedMotion()) { at.current = to; el.current!.textContent = say(to); return }
    const from = at.current, began = performance.now()
    let frame = requestAnimationFrame(function run(now) {
      if (!el.current) return
      const t = Math.min(1, Math.max(0, now - began) / 450)
      at.current = Math.round(from + (to - from) * t); el.current.textContent = say(at.current)
      if (t < 1) frame = requestAnimationFrame(run)
    })
    return () => cancelAnimationFrame(frame)
  }, [to])
  return <span ref={el}>{say(at.current)}</span>
}

export default function Download({ example, children, close }: { example: { games: number; won: number }; children: ReactNode; close: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null), photo = useRef<HTMLImageElement>(null), stage = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null), notice = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null), top = useRef<HTMLElement>(null)
  const wall = useRef<Wall | null>(null), asking = useRef<AbortController | null>(null), shownGames = useRef<readonly (Saved | Shown)[]>([])
  const [drawn, setDrawn] = useState<'photograph' | 'live' | 'none'>('photograph')
  const [name, setName] = useState(''), [site, setSite] = useState<Site>('chess.com')
  const [reading, setReading] = useState<Reading | null>(null), [result, setResult] = useState<Result | null>(null)
  const [problem, setProblem] = useState<Trouble | null>(null)
  const [kinds, setKinds] = useState<ReadonlySet<Kind>>(new Set()), [since, setSince] = useState(0)
  const [glass, setGlass] = useState<Glass | null>(null), [saved, setSaved] = useState<string | null>(null), [shares, setShares] = useState(false), [choosing, setChoosing] = useState(false)
  const busy = !!reading, view = busy ? 'reading' : result ? 'result' : 'example'

  const there = useMemo(() => (result ? KINDS.flatMap((k) => { const n = result.pile.games.reduce((a, g) => a + (g.kind === k ? 1 : 0), 0); return n ? [[k, n] as const] : [] }) : []), [result])
  const years = useMemo(() => (result ? [...new Set(result.pile.games.map((g) => yearOf(g.at)))].sort((a, b) => b - a) : []), [result])
  const chosen = useMemo(() => (result ? result.pile.games.flatMap((g, i) => (kinds.has(g.kind) && yearOf(g.at) >= since ? [i] : [])) : []), [result, kinds, since])
  const [made, setMade] = useState<ReturnType<typeof arrange>['knight']>(null)
  const bytes = useMemo(() => (result && chosen.length ? result.pile.file.bytes(chosen) : 0), [result, chosen])

  const room = useCallback((): Room => {
    const c = canvas.current!.getBoundingClientRect(), r = stage.current!.getBoundingClientRect()
    return { left: r.left - c.left, top: r.top - c.top, width: r.width, height: r.height }
  }, [])
  const relay = useRef<(turn?: Turn, ms?: number) => void>(() => {}), turned = useRef<Result | null>(null)
  const latest = useRef({ view, saved })
  latest.current = { view, saved }
  const shape = useCallback(() => { const r = room(); return Math.min(2.4, Math.max(.6, r.width / r.height)) }, [room])
  const make = useCallback((w: Wall, laid: ReturnType<typeof arrange>, turn: Turn, ms: number) => {
    const all = { ...turn, stone: laid.stone, done: true }
    w.lay(laid, prefersReducedMotion() ? { ...all, wave: 0, back: 0 } : all); w.fit(room()); w.light({ lit: 1, power: 1, place: 1, dim: latest.current.saved ? 1 : 0 }, ms)
  }, [room])
  const example0 = useCallback(async (w: Wall) => {
    const all = tiles((await import('./example.json')).default)
    shownGames.current = all
    w.start(all)
    return { all, knight: (turn: Turn, ms: number) => make(w, arrange(knight, all, all.map((_, i) => i), shape()), turn, ms) }
  }, [make, shape])
  useEffect(() => {
    const el = canvas.current!
    if (!canShow()) { setDrawn('none'); return }
    let gone = false, watch: ResizeObserver | null = null, sight: IntersectionObserver | null = null, wait = 0, drawnBack = false
    const load = async () => {
      const made = await (await import('./wall')).createWall(el, { still: prefersReducedMotion(), onLost: () => setDrawn('none') })
      if (gone) return made.dispose()
      const still = prefersReducedMotion()
      const fit = () => {
        if (!el.clientWidth || !el.clientHeight) return
        if (latest.current.view === 'example' && !drawnBack) {
          const c = el.getBoundingClientRect(), p = photo.current!.getBoundingClientRect()
          made.hold(p.width / ACROSS, p.left - c.left + p.width / 2, p.top - c.top + p.height / 2, room())
        } else made.fit(room())
        made.resize(el.clientWidth, el.clientHeight, Math.min(window.devicePixelRatio || 1, 2))
      }
      const shown = await example0(made)
      if (gone) return made.dispose()
      made.lay(asTheyCame(shown.all.length), { wave: 0, from: 'middle' })
      fit()
      if (still) { drawnBack = true; shown.knight(AT_ONCE, 0) }
      let was = shape()
      watch = new ResizeObserver(() => {
        fit()
        const now = shape()
        if (Math.abs(Math.log(now / was)) < .06 || latest.current.view === 'reading') return
        was = now
        if (latest.current.view === 'example') { if (drawnBack) shown.knight(AT_ONCE, 0) } else relay.current()
      }); watch.observe(el)
      sight = new IntersectionObserver(([e]) => made.watch(e!.isIntersecting)); sight.observe(el)
      wall.current = made
      setDrawn('live')
      const now = latest.current
      if (now.view !== 'example') { drawnBack = true; return }
      if (!still) wait = window.setTimeout(() => { drawnBack = true; if (latest.current.view === 'example') shown.knight({ wave: 1.3, from: 'middle', back: 3400 }, 3400) }, 900)
    }
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 200))
    idle(() => { if (!gone) load().catch(() => { if (!gone) setDrawn('none') }) })
    return () => { gone = true; clearTimeout(wait); watch?.disconnect(); sight?.disconnect(); wall.current?.dispose(); wall.current = null }
  }, [example0, room, shape])
  useEffect(() => {
    const w = wall.current
    if (!w || !result) return
    setGlass(null); w.lift(null)
    relay.current = (turn = AT_ONCE, ms = 0) => { const laid = arrange(knight, result.pile.games, chosen, shape()); setMade(laid.knight); make(w, laid, turn, ms) }
    if (turned.current !== result) { relay.current({ wave: 0, from: 'lamp', rises: true }, 0); w.rise(1) }
    else relay.current({ wave: .5, from: 'words' }, 500)
    turned.current = result
    // eslint-disable-next-line react-hooks/exhaustive-deps -- laid out again only when other games are chosen
  }, [result, chosen])

  const lift = useCallback((i: number | null, x = 0, y = 0, pinned = false) => {
    const w = wall.current, el = canvas.current
    if (!w || !el) return
    if (i === null || !shownGames.current[i]) { w.lift(null); setGlass(null); return }
    const r = room(), top = r.top
    if (window.innerWidth <= 600 || window.innerHeight <= 500) {
      const high = Math.max(top + 11, 62), low = Math.min(el.clientHeight, window.innerHeight - el.getBoundingClientRect().top), side = Math.min(176, low - high - 15, Math.round(r.width * .47)), at = { left: r.left + 15, top: y > (top + low) / 2 ? high : low - side - 15 }
      w.lift(i, at.left, at.top, side)
      setGlass({ i, ...at, size: side, pinned, beside: Math.min(190, r.width - side - 33) })
      return
    }
    const side = pinned ? LARGE : 200, under = pinned ? 124 : 84, over = y - LARGE - 142 > top
    const at = { left: Math.max(r.left + (r.left > 40 ? 64 : 8), Math.min(el.clientWidth - side - 8, x - side / 2)), top: over ? y - side - under - 18 : Math.max(top, Math.min(el.clientHeight - side - under - 8, y + 22)) }
    w.lift(i, at.left, at.top, side)
    setGlass({ i, ...at, size: side, pinned, beside: null })
  }, [room])
  const point = (e: React.PointerEvent) => {
    if (!busy && e.pointerType === 'mouse') { const c = canvas.current!.getBoundingClientRect(); wall.current?.lean(e.clientX - c.left, e.clientY - c.top) }
    if (e.pointerType === 'mouse' && canvas.current) { const c = canvas.current.getBoundingClientRect(); stage.current!.parentElement!.style.cursor = !busy && wall.current?.at(e.clientX - c.left, e.clientY - c.top) != null && e.clientX - c.left > room().left ? 'pointer' : '' }
    if (busy || !wall.current || (glass?.pinned && e.type === 'pointermove') || (e.type === 'pointermove' && e.pointerType !== 'mouse')) return
    const c = canvas.current!.getBoundingClientRect(), x = e.clientX - c.left, y = e.clientY - c.top, i = x < room().left ? null : wall.current.at(x, y)
    if (e.type === 'pointermove') { if (i !== glass?.i) lift(i, x, y); return }
    if (glass?.pinned) lift(null); else lift(i, x, y, i !== null)
  }
  useEffect(() => {
    if (!glass?.pinned) return
    const away = (e: KeyboardEvent) => { if (e.key === 'Escape') lift(null) }
    const beside = (e: PointerEvent) => { if (!stage.current?.parentElement?.contains(e.target as Node)) lift(null) }
    window.addEventListener('keydown', away); window.addEventListener('pointerup', beside)
    return () => { window.removeEventListener('keydown', away); window.removeEventListener('pointerup', beside) }
  }, [glass?.pinned, lift])
  const held = glass ? shownGames.current[glass.i] : undefined, heldGame = result && held ? held as Saved : null

  useEffect(() => { void import('@/components/insights/picture').then((m) => setShares(m.canShare())) }, [])
  useEffect(() => { if (result) heading.current?.focus({ preventScroll: true }) }, [result])
  const read = useCallback(async (pile: Pile) => {
    asking.current?.abort()
    const stop = new AbortController(), from = pile.games.length, still = prefersReducedMotion()
    let base: { done: number; at: number } | null = null
    asking.current = stop
    setProblem(null); setResult(null); setSaved(null); setGlass(null); setChoosing(false)
    setReading({ count: counted(pile.games), oldest: null, progress: { done: 0, of: null }, left: '' })
    const w = wall.current
    let floor: Bed | null = null, laidAt = 0
    const lay = (total: number, turn: Turn) => {
      const b = bed(knight, Math.max(total, pile.games.length), shape(), maker(pile.games)), at = turn.rises ? b.place(pile.games.map((g) => g.result)) : []
      laidAt = performance.now()
      w!.lay({ ids: at.map((_, i) => i), cells: Int16Array.from(at.flatMap((c) => c!)), box: b.box, frame: b.frame }, { ...turn, wave: still ? 0 : turn.wave, stone: true })
      return b
    }
    const bring = (had: number, progress: Progress) => {
      if (!w) return
      const count = pile.games.length, some = pile.games.slice(had), part = share(count, progress), lags = !!floor && floor.level() < Math.min(part, .96) - .1, total = lags ? count / part : expected(count, progress, pile.site), since = performance.now() - laidAt
      if (floor && count <= floor.places && !((lags || misfits(floor.places, count, total)) && since > 1500)) w.add(some, Int16Array.from(floor.place(some.map((g) => g.result)).flatMap((c) => c!)))
      else {
        w.add(some)
        if (!floor && since < SILVER && !still) return
        floor = lay(Math.min(total, Math.floor(count / Math.max(.001, w.risen()))), { wave: 0, from: 'words', rises: true })
      }
      w.rise(Math.min(part, floor.level(), .96) / 1.1)
    }
    if (w) {
      w.lift(null); w.fit(room()); w.start(pile.games)
      shownGames.current = pile.games
      lay(from ? from * 1.3 : example.games, { wave: .7, from: 'words' })
      w.light({ lit: 1, power: .6, place: 0, dim: 0 }, 1100)
    }
    const finish = (stopped: Result['stopped']) => {
      const has = new Set(pile.games.map((g) => g.kind))
      if (has.size > 1) has.delete('variant')
      setKinds(has); setSince(0); setReading(null); setResult({ pile, stopped })
    }
    const { readAll } = await import('@/lib/download/read'), { ReadError } = await import('@/lib/insights/read')
    try {
      await readAll(pile.site, pile.name, {
        signal: stop.signal, from: pile.next, have: from,
        onGames(some, pgns, next, progress, without) {
          if (stop.signal.aborted) return
          const had = pile.games.length
          for (const g of some) pile.games.push(g)
          pile.file.add(pgns)
          pile.next = next; pile.without += without
          if (some.length) bring(had, progress)
          base ??= { done: progress.done, at: performance.now() }
          setReading({ count: counted(pile.games), oldest: pile.games[pile.games.length - 1]?.at ?? null, progress, left: left(progress, base.done, performance.now() - base.at) })
        },
      })
      if (!stop.signal.aborted) finish(null)
    } catch (e) {
      if (asking.current !== stop) return
      if (stop.signal.aborted && pile.games.length) return finish('asked')
      const what = e instanceof ReadError ? e.problem : 'unreachable'
      if (pile.games.length) return finish(what)
      setReading(null)
      if (wall.current) (await example0(wall.current)).knight({ wave: .7, from: 'words' }, 900)
      if (stop.signal.aborted) return
      setProblem({ ...trouble(what, pile.site, pile.name), site: pile.site, name: pile.name })
      requestAnimationFrame(() => {
        if (window.matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
        notice.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' })
      })
    }
  }, [example0, example.games, room, shape])
  useEffect(() => () => { const a = asking.current; asking.current = null; a?.abort() }, [])

  const ask = (who: string, where: Site) => {
    input.current?.blur()
    top.current?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    void read({ name: who, site: where, games: [], file: new PgnFile(), next: undefined, without: 0 })
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const who = name.trim().replace(/^@/, '')
    if (!who) return input.current?.focus()
    ask(who, site)
  }
  const again = () => {
    setResult(null); setSaved(null); setName(''); setChoosing(false); lift(null)
    if (wall.current) void example0(wall.current).then((shown) => shown.knight({ wave: .7, from: 'words' }, 900))
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }))
  }
  const fileName = (pile: Pile) => `${pile.name.toLowerCase()}-${pile.site === 'lichess' ? 'lichess' : 'chess-com'}.pgn`
  const keepFile = () => {
    if (!result || !chosen.length) return
    save(result.pile.file.make(chosen), fileName(result.pile))
    setSaved(fileName(result.pile))
    lift(null)
    if (next && wall.current) { wall.current.light({ dim: 1 }, 900); if (!saved) wall.current.front(next.ids) }
  }
  const choose = (set: () => void) => { setSaved(null); wall.current?.front([]); wall.current?.light({ dim: 0 }, 500); set() }
  const keepPicture = async () => {
    if (!wall.current || !result) return
    const { savePicture } = await import('./picture')
    await savePicture(wall.current, {
      name: result.pile.name, games: chosen.length, kind: kinds.size === 1 && there.length > 1 ? kindName([...kinds][0]!, result.pile.site).toLowerCase() : '', day,
      lay: (aspect) => arrange(knight, result.pile.games, chosen, aspect),
    })
  }

  const day = useMemo(() => (result ? busiest(chosen.map((i) => result.pile.games[i]!)) : null), [result, chosen])
  const next = useMemo(() => (result ? report(result.pile.games) : null), [result])
  const variants = kinds.has('variant') ? 0 : there.find(([k]) => k === 'variant')?.[1] ?? 0
  const picked = !!result && (since > 0 || there.some(([k]) => k !== 'variant' && !kinds.has(k)))
  const leftOut = result ? missing(picked || choosing ? 0 : variants, result.pile.without, result.pile.site) : ''
  const known = useMemo(() => (result ? { name: result.pile.name, platform: result.pile.site } : null), [result])
  const first = chosen.length && result ? result.pile.games[chosen[chosen.length - 1]!]!.at : null, newest = chosen.length && result ? result.pile.games[chosen[0]!]!.at : null

  const older = result?.stopped && (
    <p role="status" className={s.stopped}>
      {result.stopped === 'asked' ? 'You stopped early, so the oldest games are missing.' : `${trouble(result.stopped, result.pile.site, result.pile.name).what} The oldest games are missing.`}{' '}
      <button type="button" onClick={() => void read(result.pile)}>Get the rest</button>
    </p>
  )

  return (
    <>
      <section ref={top} className={s.first} data-view={view} data-drawn={drawn} aria-labelledby="download-title">
        <div className={s.picture} onPointerMove={point} onPointerUp={point} onPointerLeave={(e) => { wall.current?.lean(null); if (e.pointerType === 'mouse' && !glass?.pinned) lift(null) }}>
          <div className={s.boards}>
            {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
            <img ref={photo} src="/download/wall-1200.webp" srcSet="/download/wall-1200.webp 1200w, /download/wall-2400.webp 2400w" sizes="(max-width: 960px) 1040px, 240vh" width={2400} height={1200} alt="Small chess boards side by side, each at the last move of a real game. The games lost are dark." fetchPriority="high" draggable={false} />
            {drawn === 'none' && (
              // eslint-disable-next-line @next/next/no-img-element -- already sized and compressed
              <img className={s.finished} src="/download/example.webp" width={1130} height={1000} alt="" draggable={false} />
            )}
          </div>
          <canvas ref={canvas} aria-hidden="true" />
          <div ref={stage} className={s.stage} aria-hidden="true" />
          {result && drawn === 'live' && chosen.length >= WORTH && <button type="button" className={s.keep} onPointerUp={(e) => e.stopPropagation()} onClick={() => void keepPicture()}>{shares ? 'Share the picture' : 'Save the picture'}</button>}
          <input type="range" min={0} max={Math.max(0, (result ? chosen.length : example.games) - 1)} value={glass ? Math.max(0, result ? chosen.indexOf(glass.i) : glass.i) : 0} disabled={busy || drawn !== 'live'} aria-label="Look at a game" aria-valuetext={held ? ending(held.result, held.white) : 'None'}
            onChange={(e) => { const i = result ? chosen[Number(e.target.value)] : Number(e.target.value), at = i === undefined ? null : wall.current?.spot(i); if (at) lift(i!, at.x, at.y, true) }} />
          {glass && held && (
            <div className={s.glass} data-pinned={glass.pinned || undefined} onPointerUp={(e) => { if (e.pointerType === 'mouse' || (e.target as Element).closest('a, button')) e.stopPropagation() }} style={glass.beside ? { transform: `translate(${glass.left + glass.size + 2}px, ${glass.top - 3}px)`, width: glass.beside, height: glass.size + 6 } : { transform: `translate(${glass.left - 3}px, ${glass.top + glass.size + 2}px)`, width: glass.size + 6 }}>
              {glass.pinned && <button type="button" className={s.shut} aria-label="Close" onClick={() => lift(null)}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" /></svg></button>}
              <p><b>{ending(held.result, held.white)}</b>{heldGame && <> against {heldGame.them} <span>{new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(heldGame.at)}</span></>}</p>
              {glass.pinned && heldGame && result && (
                <p>
                  {heldGame.url && <a href={heldGame.url} target="_blank" rel="noopener noreferrer">Open it</a>}
                  <button type="button" onClick={() => save(result.pile.file.make([glass.i]), `${result.pile.name.toLowerCase()}-${new Date(heldGame.at).toISOString().slice(0, 10)}.pgn`)}>Save it</button>
                </p>
              )}
            </div>
          )}
        </div>

        <div className={s.words}>
          <h1 id="download-title" className={view === 'example' ? undefined : s.hidden}>All your chess games, in one file</h1>
          {view === 'example' && (
            <>
              <p>Every public game on Chess.com or Lichess, saved as PGN. Free, no account.</p>
              <form onSubmit={submit} className={landing.form}>
                <div className={landing.fields}>
                  <div className={landing.platformPicker} role="group" aria-label="Platform">
                    {SITES.map(([id, label]) => <button key={id} type="button" onClick={() => setSite(id)} aria-pressed={site === id} className={landing.platformButton}>{label}</button>)}
                  </div>
                  <input ref={input} {...CHESS_USERNAME_FIELD} className={landing.username} value={name} onChange={(e) => setName(e.target.value)} placeholder={chessUsernameText('Username')} aria-label={chessUsernameText(`${SITE_NAMES[site]} username`)} aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'download-trouble' : undefined} />
                  <button type="submit" className={landing.analyzeButton}>Get the games</button>
                </div>
              </form>
              {problem ? (
                <div ref={notice} role="alert" id="download-trouble" className={`${landing.alert} ${s.alert}`}>
                  <p><strong>{problem.what}</strong>{problem.then && <span>{problem.then}</span>}</p>
                  {problem.other && <button type="button" className={landing.secondary} onClick={() => { setSite(otherSite(problem.site)); ask(problem.name, otherSite(problem.site)) }}>Look on {SITE_NAMES[otherSite(problem.site)]}</button>}
                </div>
              ) : <p className={s.caption}><b>One player’s {games(example.games)}, each at its last move.</b>{` The ${say(example.won)} wins make the knight.`}</p>}
            </>
          )}
          {view !== 'example' && (
            <h2 ref={heading} tabIndex={-1} className={s.count} aria-hidden={busy || undefined}>
              <Count to={reading ? reading.count : chosen.length} />{' '}<span className={s.hidden}>{chosen.length === 1 ? 'game' : 'games'}</span>
            </h2>
          )}
          {reading && (
            <div className={s.reading}>
              <p role="status">{reading.count && reading.oldest ? `${reading.count === 1 ? 'game' : 'games'} so far, back to ${month(reading.oldest)}` : `Asking ${SITE_NAMES[site]} for the games`}</p>
              {reading.progress.of && <progress className={s.bar} value={reading.progress.done} max={Math.max(reading.progress.of, reading.progress.done)} aria-label="Games read" />}
              <p className={s.small}>{reading.left}</p>
              <button type="button" className={landing.secondary} onClick={() => asking.current?.abort()}>{reading.count ? 'Stop here and keep these' : 'Cancel'}</button>
            </div>
          )}
          {result && (
            <div className={s.result} data-saved={saved ? true : undefined}>
              <p className={s.whose}>
                {first === null || newest === null ? 'No games chosen.' : <>{picked ? `of ${say(result.pile.games.length)} ` : ''}{chosen.length === 1 && !picked ? 'game' : 'games'} by {result.pile.name}, {short(first) === short(newest) ? month(first) : `${short(first)} to ${short(newest)}`}.</>}
                {drawn === 'live' && made && <span>The {say(made.count)} {made.of === 'won' ? 'wins' : 'losses'} make the knight.</span>}
                {day && <span>{mostInADay(day)}</span>}
              </p>
              {!saved && older}
              <div className={s.file} data-saved={saved ? true : undefined}>
                <p role="status">{saved ? `Saved ${saved}` : ''}</p>
                <button type="button" className={saved ? undefined : landing.primary} disabled={!chosen.length} onClick={keepFile}>{saved ? 'Save again' : `Save as one PGN file${chosen.length ? `, ${size(bytes)}` : ''}`}</button>
              </div>
              {leftOut && !saved && (
                <p className={s.small}>{leftOut}{!!variants && !picked && !choosing && <> <button type="button" onClick={() => choose(() => setKinds((now) => new Set(now).add('variant')))}>Add the {variants === 1 ? 'variant' : 'variants'}</button></>}</p>
              )}
              {saved && next && <Next name={result.pile.name} site={result.pile.site} shown={drawn === 'live'} games={next.ids.length} only={next.only} />}
              <div className={s.more}>
                {(there.length > 1 || years.length > 1) && <button type="button" aria-expanded={choosing} aria-controls="download-choice" onClick={() => setChoosing(!choosing)}>Choose games</button>}
                <button type="button" onClick={again}>Another player</button>
              </div>
              <div id="download-choice" className={s.choice} hidden={!choosing}>
                {there.length > 1 && (
                  <fieldset>
                    <legend className={s.hidden}>Kinds of games</legend>
                    {there.map(([k, n]) => (
                      <label key={k}>
                        <input type="checkbox" checked={kinds.has(k)} onChange={() => choose(() => setKinds((now) => { const next = new Set(now); if (!next.delete(k)) next.add(k); return next }))} />
                        {kindName(k, result.pile.site)} <span>{say(n)}</span>
                      </label>
                    ))}
                  </fieldset>
                )}
                {there.length > 1 && there.some(([k]) => k === 'variant') && <p className={s.small}>Some chess programs cannot open variants.</p>}
                {years.length > 1 && (
                  <label>From <select value={since} onChange={(e) => choose(() => setSince(Number(e.target.value)))}>
                    <option value={0}>the first game</option>
                    {years.slice(0, -1).map((y) => <option key={y} value={y}>{y}</option>)}
                  </select></label>
                )}
              </div>
              {saved && older}
            </div>
          )}
        </div>
      </section>
      {children}
      <GuestName.Provider value={known}>{close}</GuestName.Provider>
    </>
  )
}
