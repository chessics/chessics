'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { GuestName } from '@/components/landing/guest-name'
import landing from '@/components/landing/landing.module.css'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'
import { saveGuestSession, STORAGE_MESSAGE } from '@/lib/guest-session'
import { afterLoss, busiestDay, count, inOrder, judge, pawns, timeSpent, total, unitFor, type Counts, type Day, type Found, type Game, type Three } from '@/lib/insights/count'
import { MOST, type Mark, type Problem, type Site } from '@/lib/insights/read'
import { afterWords, answer, card, dayWords, hourLine, problemText, rows, shareOf, soFar, type Answer } from '@/lib/insights/words'
import { prefersReducedMotion } from '@/lib/motion'
import type { Dial } from './dial'
import Flat from './Flat'
import { SMALL, WIDE } from './layout'
import Rows from './Rows'
import s from './insights.module.css'

const PHONE = '(max-width: 960px)'
const SITES: [Site, string][] = [['chess.com', 'Chess.com'], ['lichess', 'Lichess']]
const say = (n: number) => n.toLocaleString('en-US')
const month = (at: number) => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(at)
const DAYTIME = 9.5
const restOn = (a: Answer): [number, number] => (a.from === null ? [DAYTIME, 0] : [a.from + 1.5, 1])

interface Reading { name: string; site: Site; games: Game[]; next: Mark | undefined;  helping: number }
type View = 'hours' | 'day' | 'after'
interface Result extends Reading { counts: Counts; found: Found; said: Answer; day: Day | null;  after: Game[];  lead: 'hours' | 'after'; more: boolean; stopped: Problem | 'asked' | null }

function canShow() {
  if ((navigator.hardwareConcurrency ?? 2) < 4 || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false
  try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false }
}

export default function Insights({ example, children, close }: { example: { hours: Three[]; found: Found['hours'] }; children: ReactNode; close: ReactNode }) {
  const router = useRouter()
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const top = useRef<HTMLElement>(null)
  const dial = useRef<Dial | null>(null)
  const asking = useRef<AbortController | null>(null)
  const [drawn, setDrawn] = useState<'photograph' | 'live' | 'flat'>('photograph')
  const [name, setName] = useState('')
  const [site, setSite] = useState<Site>('chess.com')
  const [reading, setReading] = useState<Reading | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [problem, setProblem] = useState<[string, string] | null>(null)
  const [hour, setHour] = useState<number | null>(null)
  const [view, setView] = useState<View>('hours')
  const [shares, setShares] = useState(false)
  const [leading, setLeading] = useState<(NonNullable<ReturnType<typeof soFar>> & { day: string | null }) | null>(null)
  const looked = useRef(0)

  const day = result && view === 'day' ? result.day : null, after = result && view === 'after' ? result.found.after : null
  const only = useMemo(() => (!result || view === 'hours' ? null : view === 'after' ? result.after : result.day?.games ?? null), [result, view]), onlyHours = useMemo(() => (only ? count(only).hours : null), [only])
  const ofExample = useMemo(() => answer(example.hours, example.found, { who: 'player' }), [example]), shown = result?.said ?? ofExample
  const hours = useMemo(() => (reading ? count(reading.games).hours : onlyHours ?? (result ? result.counts.hours : example.hours)), [reading, result, example, onlyHours])
  const unit = unitFor(hours), ordered = useMemo(() => (day ? inOrder(day.games) : null), [day]), standing = useMemo(() => ordered ?? pawns(hours, unit), [ordered, hours, unit])
  useEffect(() => {
    if (!reading) { looked.current = 0; setLeading(null); return }
    const now = performance.now()
    if (now - looked.current < 1200) return
    const next = soFar(hours)
    if (next) { const most = busiestDay(reading.games); looked.current = now; setLeading({ ...next, day: most && dayWords(most).short }) }
  }, [reading, hours])
  const where: [number, number] = only ? [hours.reduce((a, h, i) => (total(h) > total(hours[a]!) ? i : a), 0) + .5, .8] : restOn(shown)
  const latest = useRef({ standing, shown, where, reading: false })
  latest.current = { standing, shown, where, reading: !!reading }

  useEffect(() => {
    const el = canvas.current!
    if (!canShow()) { setDrawn('flat'); return }
    let gone = false, watch: ResizeObserver | null = null, sight: IntersectionObserver | null = null, wait = 0
    const light = window.matchMedia('(pointer: coarse)').matches
    const load = () => import('./dial').then((m) => m.createDial(el, { light, small: window.matchMedia(PHONE).matches, onLost: () => setDrawn('flat') })).then((made) => {
      if (gone) return made.dispose()
      const fit = () => {
        if (!el.clientWidth || !el.clientHeight) return
        made.frame(window.matchMedia(PHONE).matches ? SMALL : WIDE)
        made.resize(el.clientWidth, el.clientHeight, Math.min(window.devicePixelRatio || 1, 2, 2600 / el.clientWidth))
      }
      fit()
      watch = new ResizeObserver(fit)
      watch.observe(el)
      sight = new IntersectionObserver(([e]) => made.watch(e!.isIntersecting))
      sight.observe(el)
      const now = latest.current
      made.show(now.standing, true)
      made.mark(now.reading ? null : now.shown.from, now.shown.sure, true)
      made.rest(...now.where, true)
      dial.current = made
      setDrawn('live')
      if (now.reading) made.turn()
      else if (!prefersReducedMotion()) wait = window.setTimeout(() => { if (!latest.current.reading) made.rest(...latest.current.where) }, 900)
    }).catch(() => { if (!gone) setDrawn('flat') })
    const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 300))
    idle(() => { if (!gone) load() })
    return () => { gone = true; clearTimeout(wait); watch?.disconnect(); sight?.disconnect(); dial.current?.dispose(); dial.current = null }
  }, [])

  const busy = !!reading
  useEffect(() => {
    const d = dial.current
    if (!d) return
    const still = prefersReducedMotion()
    d.show(standing, still)
  }, [standing])
  const marked = busy ? leading?.from ?? null : only ? null : shown.from, lifted = !busy && !only && shown.sure
  useEffect(() => { dial.current?.mark(marked, lifted, prefersReducedMotion()) }, [marked, lifted])
  useEffect(() => {
    const d = dial.current
    if (!d || (!busy && !result)) return
    const still = prefersReducedMotion()
    if (busy) { if (still) d.rest(DAYTIME, 0, true); else d.turn() } else d.rest(...latest.current.where, still)
  }, [busy, result, only])

  const look = useCallback((h: number | null) => {
    setHour(h)
    const d = dial.current
    if (!d) return
    const [time, near] = h === null ? latest.current.where : [h + .5, .9]
    if (prefersReducedMotion()) d.rest(time, near, true)
    else d.follow(time, near)
  }, [])
  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy || !dial.current || (e.pointerType !== 'mouse' && e.type === 'pointermove' && !e.buttons)) return
    const box = e.currentTarget.getBoundingClientRect(), time = dial.current.timeUnder((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
    const h = time === null ? null : Math.floor(time)
    if (h !== hour) look(h)
  }

  useEffect(() => { if (result) heading.current?.focus({ preventScroll: true }) }, [result, view])
  useEffect(() => { void import('./picture').then((m) => setShares(m.canShare())) }, [])
  const read = useCallback(async (start: Reading) => {
    asking.current?.abort()
    const stop = new AbortController(), now: Reading = { ...start }
    asking.current = stop
    setProblem(null); setResult(null); setHour(null); setReading({ ...now })
    const finish = (more: boolean, stopped: Result['stopped']) => {
      const counts = count(now.games), found = judge(now.games, counts), lead = found.after.sure && !found.hours.top ? 'after' : 'hours'
      setView(lead)
      setResult({ ...now, counts, found, lead, said: answer(counts.hours, found.hours, { spent: timeSpent(now.games), more }), day: busiestDay(now.games), after: afterLoss(now.games).which, more, stopped })
      setReading(null)
    }
    const { readGames, ReadError } = await import('@/lib/insights/read')
    try {
      const { more } = await readGames(now.site, now.name, {
        signal: stop.signal, have: now.games.length, from: now.next, helping: now.helping, before: now.games.length ? now.games[now.games.length - 1]!.at : undefined,
        onGames(some, next) { now.games = [...now.games, ...some]; now.next = next; if (!stop.signal.aborted) setReading({ ...now }) },
      })
      if (!stop.signal.aborted) finish(more, null)
    } catch (e) {
      if (asking.current !== stop) return
      if (stop.signal.aborted) { if (now.games.length) finish(true, 'asked'); else setReading(null); return }
      const what = e instanceof ReadError ? e.problem : 'unreachable'
      if (now.games.length) return finish(true, what)
      setReading(null)
      setProblem(problemText(what, now.site, now.name))
      requestAnimationFrame(() => {
        input.current?.focus({ preventScroll: true })
        input.current?.form?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
      })
    }
  }, [])
  useEffect(() => () => { const a = asking.current; asking.current = null; a?.abort() }, [])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const who = name.trim().replace(/^@/, '')
    if (!who) return input.current?.focus()
    input.current?.blur()
    top.current?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    void read({ name: who, site, games: [], next: undefined, helping: 1 })
  }
  const again = () => {
    setResult(null); setHour(null); setName('')
    const [time, near] = restOn(ofExample)
    dial.current?.rest(time, near, prefersReducedMotion())
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }))
  }
  const check = () => {
    if (!result) return
    if (!saveGuestSession(result.name, result.site)) return setProblem([STORAGE_MESSAGE, ''])
    router.push('/analyzing')
  }
  const save = async () => {
    if (!dial.current || !result) return
    const { savePicture } = await import('./picture')
    dial.current.show(standing, true)
    dial.current.rest(...where, true)
    dial.current.mark(marked, lifted, true)
    await savePicture(dial.current, card(result.said, day ? { day } : after ? { after } : null, { name: result.name, site: result.site, games: result.games.length, unit }))
  }

  const at = hour === null ? null : only ? { when: hourLine(hour, hours[hour]!).when, what: `${total(hours[hour]!)} ${total(hours[hour]!) === 1 ? 'game' : 'games'} ${day ? 'that day' : 'right after a loss'}` } : hourLine(hour, hours[hour]!)
  const first = result?.games.length ? Math.min(...result.games.map((g) => g.at)) : null
  const list = useMemo(() => (result ? rows(result.counts, result.found, result.lead) : []), [result])
  const known = useMemo(() => (result ? { name: result.name, platform: result.site } : null), [result])
  const told = !result ? null : day ? { aside: '', shares: null, of: [], ...dayWords(day) } : after ? { aside: '', ...afterWords(after) } : { ...result.said, of: shareOf(result.said) }
  const views: [View, string][] = !result ? [] : [
    ...(result.lead === 'after' ? [['after', 'Right after a loss'] as [View, string]] : []),
    ['hours', view === 'day' && result.lead === 'hours' ? 'Back to all your games' : 'All your games by hour'],
    ...(result.day ? [['day', `Busiest day: ${say(result.day.games.length)} games`] as [View, string]] : []),
  ]
  const notice = problem && (
    <div role="alert" className={`${landing.alert} ${s.alert}`}><p><strong>{problem[0]}</strong> <span>{problem[1]}</span></p></div>
  )
  const more = (
    <section id="more" className={s.part} aria-labelledby="more-title">
      <div className={s.head}>
        <h2 id="more-title">What else your games show</h2>
        <p>Where a difference is small enough to be luck, it says so.</p>
      </div>
      <Rows rows={list} />
    </section>
  )

  return (
    <>
      <section ref={top} className={s.first} data-view={busy ? 'reading' : result ? 'result' : 'example'} data-drawn={drawn} aria-labelledby="insights-title">
        <div className={s.stage}>
          <div className={s.picture} onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => { if (e.pointerType === 'mouse' && hour !== null) look(null) }}>
            <picture>
              <source media={PHONE} srcSet="/insights/dial-phone.webp" />
              {/* eslint-disable-next-line @next/next/no-img-element -- art-directed crops, already sized and compressed */}
              <img src="/insights/dial-1200.webp" srcSet="/insights/dial-1200.webp 1200w, /insights/dial-2400.webp 2400w" sizes="min(74vw, 130vh)" alt="A round chess board with 24 hours for files. The pawns stand at the hours one player’s games were played." fetchPriority="high" draggable={false} />
            </picture>
            <canvas ref={canvas} aria-hidden="true" />
            {drawn === 'flat' && (busy || result) && <Flat pawns={standing} from={marked} lifted={lifted} />}
            <input type="range" min={0} max={23} value={hour ?? shown.from ?? 12} disabled={busy} onChange={(e) => look(Number(e.target.value))} onBlur={() => { if (hour !== null) look(null) }} aria-label="Hour of the day" aria-valuetext={(() => { const l = hourLine(hour ?? shown.from ?? 12, hours[hour ?? shown.from ?? 12]!); return `${l.when}: ${l.what}` })()} />
          </div>
        </div>
        <div className={s.legend} aria-hidden="true">
          {at && <b>{at.when}</b>}
          <ul>{(['won', 'drawn', 'lost'] as const).map((word, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- two kilobytes, already sized
            <li key={word}><span>{say(hour === null ? hours.reduce((a, h) => a + h[i]!, 0) : hours[hour]![i]!)} {word}</span><img src={`/insights/pawn-${word}.webp`} width={112} height={160} alt="" draggable={false} /></li>
          ))}</ul>
          <p>{at ? at.what : ordered ? 'One pawn is one game, in the order played' : `One pawn is ${unit === 1 ? 'one game' : `about ${unit} games`}`}{!at && after && <><br />begun within 30 minutes of a loss</>}</p>
        </div>

        <div className={s.words}>
          <h1 id="insights-title" className={busy || result ? s.hidden : undefined}>Chess.com retired Insights. See your best hours here.</h1>
          {!busy && !result && (
            <>
              <p className={s.where}>Insights now opens your Stats page. <a href="#where-it-went">See where each part went</a></p>
              {notice}
              <form onSubmit={submit} className={landing.form}>
                <div className={landing.fields}>
                  <div className={landing.platformPicker} role="group" aria-label="Platform">
                    {SITES.map(([id, label]) => <button key={id} type="button" onClick={() => setSite(id)} aria-pressed={site === id} className={landing.platformButton}>{label}</button>)}
                  </div>
                  <input ref={input} {...CHESS_USERNAME_FIELD} className={landing.username} value={name} onChange={(e) => setName(e.target.value)} placeholder={chessUsernameText('Username')} aria-label={chessUsernameText(`${site === 'lichess' ? 'Lichess' : 'Chess.com'} username`)} />
                  <button type="submit" className={landing.analyzeButton}>Show my hours</button>
                </div>
              </form>
              <p>Your browser counts your public games. Free, no account, and nothing is sent to us.</p>
              <p className={s.caption}><b>{shown.title}</b> {shown.shares && `${shown.shares[0]}% won, against ${shown.shares[1]}% in the rest of the day. `}One real Lichess player, {say(example.hours.reduce((a, h) => a + total(h), 0))} games in 2014. Hours are in UTC.</p>
            </>
          )}
          {reading && (
            <div className={s.reading}>
              <p className={s.count} aria-hidden="true">{say(reading.games.length)}</p>
              <p role="status">{reading.games.length ? `of up to ${say(MOST[reading.site] * reading.helping)} games by ${reading.name}, back to ${month(reading.games[reading.games.length - 1]!.at)}` : `Asking ${reading.site === 'lichess' ? 'Lichess' : 'Chess.com'} for ${reading.name}’s games`}</p>
              <p className={s.leading}>{leading?.text}{leading?.day && <><br />Busiest day so far: {leading.day.replace(' in one day', '')}</>}</p>
              <button type="button" className={landing.secondary} onClick={() => asking.current?.abort()}>{reading.games.length ? 'Stop here and show these' : 'Cancel'}</button>
            </div>
          )}
          {result && (
            <div key={view} className={s.result}>
              <h2 ref={heading} tabIndex={-1}>{told!.title}</h2>
              {told!.aside && <p>{told!.aside}</p>}
              {told!.shares && (
                <dl className={s.shares}>
                  {told!.shares.map((share, i) => <div key={i}><dt>{told!.of[i]}</dt><dd>{share}%</dd></div>)}
                </dl>
              )}
              <p>{told!.line}</p>
              <p className={s.turn}>
                {views.filter(([to]) => to !== view).map(([to, label]) => <button key={to} type="button" onClick={() => { setHour(null); setView(to) }}>{label}</button>)}
              </p>
              {notice}
              {result.stopped && (
                <div role="alert" className={s.stopped}>
                  <p>{result.stopped === 'asked' ? 'You stopped before the end.' : problemText(result.stopped, result.site, result.name)[0]}</p>
                  <button type="button" className={landing.textButton} onClick={() => void read(result)}>Read the rest</button>
                </div>
              )}
              <div className={s.actions}>
                <button type="button" className={landing.primary} onClick={check}>Check 10 games for hung pieces</button>
                {drawn === 'live' && <button type="button" className={landing.secondary} onClick={() => void save()}>{shares ? 'Share the picture' : 'Save the picture'}</button>}
                <button type="button" className={landing.secondary} onClick={again}>Another player</button>
              </div>
              <p className={s.small}>
                {say(result.games.length)} rated {result.games.length === 1 ? 'game' : 'games'} by {result.name}{first !== null && ` since ${month(first)}`}, by this device’s clock.
                {result.more && !result.stopped && <> <button type="button" onClick={() => void read({ ...result, helping: result.helping + 1 })}>Count older games too</button></>}
              </p>
            </div>
          )}
        </div>
      </section>
      {result && more}
      {children}
      <GuestName.Provider value={known}>{close}</GuestName.Provider>
    </>
  )
}
