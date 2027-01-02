'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, CircleAlert } from 'lucide-react'
import { notedSource } from '@/lib/analytics/source'
import { startBrowserEngine, type BrowserEngine } from '@/lib/engine/browser'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'
import { saveGuestSession, STORAGE_MESSAGE } from '@/lib/guest-session'
import { formatTimeControl } from '@/lib/review/time-control'
import { plyX, positionValue, trackArea, trackPath, valueY } from '@/lib/review/recorder/tracks'
import type { TrackPoint } from '@/lib/review/recorder/types'
import { useKeyboardMark } from '@/lib/use-keyboard-mark'
import { prefersReducedMotion } from '@/lib/motion'
import { reviewGame, stepsOf, type Progress, type SoloReview } from '@/lib/review/solo/analyse'
import { EXAMPLE } from '@/lib/review/solo/example'
import { ageLine, checkPaste, fromPgn, GamesError, gamesMessage, lichessGame, lichessLink, PASTE_MESSAGES, pastedPlayers, isGame, keepSame, recentGames, SITE_NAMES, type Site, type SoloGame } from '@/lib/review/solo/games'
import { openAt } from '@/lib/review/solo/open-at'
import { readRoute, routeHref, type SoloRoute } from '@/lib/review/solo/route'
import { pref } from '@/lib/settings/store'
import type { Color } from '@/lib/supabase/types'
import { moveLabel } from '@/lib/review/moments'
import { winChance } from '@/lib/review/win-chance'
import StudyBoard from '@/components/workbench/study/StudyBoard'
import Close from './Close'
import Scene from './Scene'
import { useTable } from './useTable'
import '@/components/workbench/study/study.css'
import './game-review.css'

const loadStudy = () => import('@/components/workbench/study/GameStudy')
const GameStudy = dynamic(loadStudy, { ssr: false })

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const ENGINE_MESSAGE = 'The engine couldn’t start in this browser. Update the browser, or try another one.'
const GAME_MESSAGE = 'The engine stopped before it finished this game. Try again.'

interface GameList { site: Site; name: string; games: SoloGame[]; asOf: number | null; readAt: number }
const LOOK_AGAIN_MS = 30_000
const STEADY_MS = 150_000

type Stage =
  | { is: 'start' }
  | { is: 'paste' }
  | { is: 'looking'; site: Site; name: string }
  | { is: 'games' } & GameList
  | { is: 'checking'; game: SoloGame }
  | { is: 'review'; game: SoloGame; review: SoloReview; at: number | null }

const day = (iso: string | null) => iso && !Number.isNaN(Date.parse(iso))
  ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(new Date(iso).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) : null
const RESULT = { win: ['W', 'Won'], loss: ['L', 'Lost'], draw: ['D', 'Drew'] } as const

function count(site: Site | null) {
  if (pref('visits') === 'off') return
  void fetch('/api/reviewed', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ platform: site ?? undefined, source: notedSource() }) }).catch(() => {})
}

function lastBoard(pgn: string): { fen: string; last: [string, string] | null } {
  try {
    const step = stepsOf(pgn).at(-1)
    return step ? { fen: step.fen_after, last: [step.from, step.to] } : { fen: START, last: null }
  } catch {
    return { fen: START, last: null }
  }
}

const wentWrong = (e: unknown, at: { site: Site; name: string }) => gamesMessage(e instanceof GamesError ? e.problem : 'unreachable', at.site, at.name)

function fade(change: () => void) {
  if (document.startViewTransition && !prefersReducedMotion()) document.startViewTransition(() => flushSync(change))
  else change()
}

export default function GameReviewTool() {
  const router = useRouter()
  const [stage, setStage] = useState<Stage>({ is: 'start' })
  const [site, setSite] = useState<Site>('chess_com')
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [pasted, setPasted] = useState<{ pgn: string; from: { site: Site; id: string } | null } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [finding, setFinding] = useState(false)
  const [pointed, setPointed] = useState<SoloGame | null>(null)
  const [progress, setProgress] = useState<Progress>({ scores: [], again: false })
  const engine = useRef<Promise<BrowserEngine> | null>(null)
  const turn = useRef(0)
  const list = useRef<GameList | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [arriving, setArriving] = useState<false | 'rising' | 'there'>(false)
  const region = useRef<HTMLDivElement>(null)
  const review = useRef<HTMLDivElement>(null)
  const room = stage.is !== 'review' || arriving !== false
  const { canvas, table, state: shown, size, boxOf } = useTable(room && stage.is !== 'start')

  const warm = useCallback(() => {
    void loadStudy()
    if (!engine.current) {
      engine.current = startBrowserEngine()
      engine.current.catch(() => { engine.current = null })
    }
    return engine.current
  }, [])
  const cool = useCallback(() => { void engine.current?.then(e => e.stop(), () => {}); engine.current = null }, [])
  useEffect(() => cool, [cool])

  const check = useCallback(async (game: SoloGame) => {
    const mine = ++turn.current
    const live = () => mine === turn.current
    setError(null)
    setArriving(false)
    setProgress({ scores: [], again: false })
    setStage({ is: 'checking', game })
    let running: BrowserEngine
    try {
      running = await warm()
    } catch {
      if (live()) setError(ENGINE_MESSAGE)
      return
    }
    try {
      let drawn = 0
      const review = await reviewGame(game, running.search, {
        lanes: running.lanes, stopped: () => !live(),
        onProgress: p => { const t = Date.now(); if (live() && (p.again || t - drawn > 90)) { drawn = t; setProgress(p) } },
      })
      if (!live()) return
      if (table.current) setArriving('rising')
      setStage({ is: 'review', game, review, at: openAt(review.props) })
      if (game !== EXAMPLE) count(game.site)
      cool()
    } catch {
      if (!live()) return
      cool()
      setError(GAME_MESSAGE)
    }
  }, [warm, cool, table])

  const read = useCallback(async (at: { site: Site; name: string }, mine: number, id?: string): Promise<GameList | null> => {
    let asOf: number | null = null
    const games = await recentGames(at.site, at.name, { game: id, onAge: t => { asOf = t } })
    if (mine !== turn.current) return null
    void warm().catch(() => {})
    return list.current = { site: at.site, name: at.name, games, asOf, readAt: Date.now() }
  }, [warm])

  const freshen = useCallback(async (closely: boolean) => {
    const kept = list.current
    if (!kept) return
    const mine = turn.current
    kept.readAt = Date.now()
    try {
      let asOf: number | null = null
      const games = await recentGames(kept.site, kept.name, { closely, onAge: t => { asOf = t } })
      if (mine !== turn.current) return
      const next = { ...kept, games: keepSame(kept.games, games), asOf }
      list.current = next
      setStage(s => s.is === 'games' ? { is: 'games', ...next } : s)
    } catch {  }
  }, [])

  const look = useCallback(async (at: { site: Site; name: string }, id?: string) => {
    const mine = ++turn.current
    setError(null)
    setPointed(null)
    const kept = list.current
    const same = kept && kept.site === at.site && kept.name.toLowerCase() === at.name.toLowerCase() ? kept : null
    if (same && (!id || same.games.some(g => isGame(g, id)))) {
      const game = id ? same.games.find(g => isGame(g, id)) : null
      if (game) void check(game)
      else {
        setStage({ is: 'games', ...same })
        if (Date.now() - same.readAt > LOOK_AGAIN_MS) void freshen(true)
      }
      return
    }
    setStage({ is: 'looking', ...at })
    try {
      const found = await read(at, mine, id)
      if (!found) return
      const game = id ? found.games.find(g => isGame(g, id)) : null
      if (game) { void check(game); return }
      setStage({ is: 'games', ...found })
    } catch (e) {
      if (mine !== turn.current) return
      fade(() => { setStage({ is: 'start' }); setError(wentWrong(e, at)) })
    }
  }, [check, read, freshen])

  const choosing = stage.is === 'games'
  useEffect(() => {
    if (!choosing) return
    const back = () => {
      if (document.visibilityState === 'visible' && list.current && Date.now() - list.current.readAt > LOOK_AGAIN_MS) void freshen(true)
    }
    const steady = setInterval(() => { if (document.visibilityState === 'visible') void freshen(false) }, STEADY_MS)
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => {
      clearInterval(steady)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('focus', back)
    }
  }, [choosing, freshen])

  const show = useCallback((route: SoloRoute) => {
    setFinding(false)
    if (route.at === 'game' || route.at === 'games') {
      setSite(route.site)
      setName(route.name)
      void look(route, route.at === 'game' ? route.id : undefined)
      return
    }
    if (route.at === 'example') { void check(EXAMPLE); return }
    turn.current++
    setError(null)
    setStage({ is: route.at })
  }, [look, check])
  const screenNow = useRef<string>('start')
  useKeyboardMark()
  const go = useCallback((route: SoloRoute) => {
    window.history.pushState(null, '', routeHref(route))
    const change = () => { window.scrollTo({ top: 0 }); show(route) }
    if (screenNow.current === 'start' || route.at === 'start') fade(change)
    else change()
  }, [show])

  useEffect(() => {
    const read = () => show(readRoute(window.location.search))
    const first = readRoute(window.location.search)
    if (first.at !== 'start') show(first)
    else {
      try {
        const kept = JSON.parse(localStorage.getItem('chessics_session') ?? 'null') as { username?: unknown; platform?: unknown } | null
        if (typeof kept?.username === 'string') { setName(kept.username); setSite(kept.platform === 'lichess' ? 'lichess' : 'chess_com') }
      } catch {  }
    }
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [show])

  const screen = stage.is === 'paste' && pasted ? 'side' : stage.is
  useEffect(() => {
    if (screenNow.current === screen) return
    screenNow.current = screen
    if (screen === 'side') window.scrollTo({ top: 0 })
    if (stage.is === 'start' && error) field.current?.focus({ preventScroll: true })
    else if (stage.is !== 'review') panel.current?.querySelector<HTMLElement>('[data-heading]')?.focus({ preventScroll: true })
  }, [stage.is, screen, error])

  const resting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const rest = (g: SoloGame | null) => {
    clearTimeout(resting.current)
    if (g) resting.current = setTimeout(() => setPointed(g), 90)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError(`Enter your ${SITE_NAMES[site]} username.`); field.current?.focus(); return }
    const at = { site, name: name.trim() }, kept = list.current
    if (kept?.site === site && kept.name.toLowerCase() === at.name.toLowerCase()) go({ at: 'games', ...at })
    else if (!finding) void find(at)
  }
  const find = async (at: { site: Site; name: string }) => {
    const mine = ++turn.current
    setFinding(true)
    void import('./table').catch(() => {})
    try {
      if (await read(at, mine)) go({ at: 'games', ...at })
    } catch (e) {
      if (mine !== turn.current) return
      setFinding(false)
      setError(wentWrong(e, at))
      field.current?.focus({ preventScroll: true })
    }
  }
  const retype = () => { turn.current++; setFinding(false); setError(null) }

  const readPaste = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const wrong = (message: string) => { setError(message); panel.current?.querySelector('textarea')?.focus() }
    const link = lichessLink(text)
    if (link) {
      const mine = ++turn.current
      try {
        const pgn = await lichessGame(link.id)
        if (mine !== turn.current) return
        const problem = checkPaste(pgn)
        if (problem) wrong(PASTE_MESSAGES[problem])
        else setPasted({ pgn, from: { site: 'lichess', id: link.id } })
      } catch (err) {
        if (mine === turn.current) wrong(err instanceof GamesError && err.problem === 'not_found' ? 'Lichess has no game at that link.' : gamesMessage('unreachable', 'lichess', ''))
      }
      return
    }
    const problem = checkPaste(text)
    if (problem) { wrong(PASTE_MESSAGES[problem]); return }
    setPasted({ pgn: text.trim(), from: null })
  }

  const player = stage.is === 'review' && stage.game.site ? stage.game.player : null
  const ten = () => {
    if (!player || stage.is !== 'review') { router.push('/'); return }
    if (saveGuestSession(player, stage.game.site === 'lichess' ? 'lichess' : 'chess.com')) router.push('/analyzing')
    else setError(STORAGE_MESSAGE)
  }

  const checking = stage.is === 'checking' ? stage.game : null
  const steps = useMemo(() => {
    try { return checking ? stepsOf(checking.pgn) : [] } catch { return [] }
  }, [checking])
  const games = stage.is === 'games' ? stage.games : null
  const over = pointed ?? games?.[0] ?? null
  const done = progress.scores.length
  const slips = useMemo(() => !checking ? [] : progress.scores.flatMap((cp, i) => {
    const sign = checking.color === 'white' ? 1 : -1
    if ((i % 2 === 0) !== (checking.color === 'white')) return []
    const cost = winChance(sign * (i ? progress.scores[i - 1] : 0)) - winChance(sign * cp)
    return cost >= 10 ? [{ step: i, cost }] : []
  }), [checking, progress.scores])
  const worst = progress.again ? slips.reduce<{ step: number; cost: number } | null>((a, b) => !a || b.cost > a.cost ? b : a, null) : null
  const board = useMemo(() => {
    if (checking) {
      const at = steps[worst ? worst.step : done - 1]
      return { fen: at?.fen_after ?? START, last: at ? [at.from, at.to] as [string, string] : null, side: checking.color }
    }
    if (over) return { ...lastBoard(over.pgn), side: over.color }
    if (pasted) return { ...lastBoard(pasted.pgn), side: 'white' as Color }
    return { fen: START, last: null, side: 'white' as Color }
  }, [checking, steps, worst, done, over, pasted])

  useEffect(() => {
    if (shown !== 'ready' || stage.is === 'start' || stage.is === 'review') return
    table.current?.place(board.fen, { move: board.last, fast: !!checking && !progress.again })
  }, [shown, table, board, stage.is, checking, progress.again])
  const turnTo = checking ? -26 + 44 * (done / Math.max(1, steps.length)) : -24
  const seen = useRef(false)
  useEffect(() => {
    const box = boxOf(region.current)
    if (shown !== 'ready' || stage.is === 'review' || !box) { if (shown !== 'ready') seen.current = false; return }
    table.current?.look(board.side, box, { turn: turnTo, height: checking ? 46 : 38, now: !seen.current })
    seen.current = true
  }, [shown, table, boxOf, board.side, turnTo, checking, stage.is, size])
  useEffect(() => {
    if (shown !== 'ready' || stage.is === 'review') return
    if (!slips.length) { table.current?.dark(); return }
    const at = worst ?? slips[slips.length - 1]
    if (steps[at.step]) table.current?.light(steps[at.step].to, at.cost >= 20 ? 'blunder' : 'mistake')
  }, [shown, table, slips, worst, steps, stage.is])

  useLayoutEffect(() => {
    if (arriving !== 'rising' || stage.is !== 'review') return
    let over = false
    const { game, review: made, at } = stage
    const move = at ? made.props.moves[at - 1] : null
    const step = stepsOf(game.pgn).at(at ? at - 1 : -1)
    const finish = () => { if (!over) setArriving('there') }
    const late = setTimeout(finish, 3500)
    const go = (tries: number) => {
      if (over) return
      const box = boxOf(review.current?.querySelector('.study-squares'))
      if (!table.current) return finish()
      if (!box) { if (tries > 90) finish(); else requestAnimationFrame(() => go(tries + 1)); return }
      if (step) {
        table.current.dark()
        const sign = game.color === 'white' ? 1 : -1
        const cost = move && step.ply % 2 === (sign > 0 ? 1 : 0) ? winChance(sign * (move.eval_before ?? 0)) - winChance(sign * (move.eval_after ?? 0)) : 0
        if (cost >= 10) table.current.light(step.to, cost >= 20 ? 'blunder' : 'mistake')
        table.current.place(step.fen_after, { move: [step.from, step.to] })
      }
      void table.current.land(game.color, box, 1100).then(finish)
    }
    go(0)
    return () => { over = true; clearTimeout(late) }
  }, [arriving, stage, table, boxOf])
  useEffect(() => {
    if (arriving !== 'there') return
    const t = setTimeout(() => setArriving(false), 260)
    return () => clearTimeout(t)
  }, [arriving])

  const line = useMemo((): TrackPoint[] => {
    if (!checking) return []
    return [{ ply: 0, value: positionValue(0, checking.color) }, ...progress.scores.map((cp, i) => ({ ply: i + 1, value: positionValue(cp, checking.color) }))] as TrackPoint[]
  }, [checking, progress.scores])

  const result = stage.is === 'review' ? stage : null
  const example = result?.game === EXAMPLE
  const own = () => go({ at: 'start' })
  return (
    <>
      <Bar solid={!!result} tall={stage.is === 'start'}>
        {result ? (
          <>
            <Back game={result.game} go={go} />
            <button type="button" className="gr-ten" onClick={example ? own : ten}>
              {example ? <><span className="gr-long">Review your own game</span><span className="gr-short">Review yours</span></> : <><span className="gr-long">Check {player ? 'your last ' : ''}10 games</span><span className="gr-short">Check 10 games</span></>}
            </button>
          </>
        ) : checking ? <Back game={checking} go={go} /> : (
          <>
            <Link href="/about" className="gr-link gr-how">How it works</Link>
            <Link href="/login" className="gr-link">Sign in</Link>
            <Link href="/signup" className="topbar-action">Create account</Link>
          </>
        )}
      </Bar>

      {stage.is === 'start' && (
        <div className="gr-start" ref={panel}>
          <Scene />
          <div className="gr-hello">
            <h1 data-heading tabIndex={-1}>Free chess game review</h1>
            <p className="gr-lead">See the move where your game turned, and what to play instead.</p>
            <div className="gr-ask">
              <form onSubmit={submit} className="gr-form">
                <fieldset className="gr-sites">
                  <legend className="sr-only">Where you play</legend>
                  {(['chess_com', 'lichess'] as const).map(s => (
                    <button key={s} type="button" aria-pressed={site === s} onClick={() => { setSite(s); retype() }}>{SITE_NAMES[s]}</button>
                  ))}
                </fieldset>
                <input ref={field} {...CHESS_USERNAME_FIELD} value={name} onChange={e => { setName(e.target.value); retype() }} onFocus={() => { void import('./table').catch(() => {}) }}
                  placeholder={chessUsernameText(`Your ${SITE_NAMES[site]} username`)} aria-label={chessUsernameText(`Your ${SITE_NAMES[site]} username`)}
                  aria-invalid={!!error || undefined} aria-describedby={error ? 'gr-error' : undefined} />
                {error && <ErrorNote text={error} />}
                <button type="submit" className="gr-primary" aria-disabled={finding || undefined}>{finding ? 'Finding games…' : 'Choose a game'}</button>
              </form>
              <p className="gr-under"><span>No account, no daily limit.</span> <button type="button" className="gr-quiet" onClick={() => go({ at: 'paste' })}>Paste a game instead</button></p>
            </div>
          </div>
          <div className="gr-story">
            <p>In 2006 Kramnik allowed mate in one here.</p>
            <button type="button" className="gr-quiet" onClick={() => go({ at: 'example' })}>See the full review</button>
          </div>
        </div>
      )}

      {room && stage.is !== 'start' && (
      <div className="gr-room" data-stage={stage.is} data-leaving={arriving || undefined}>
        <canvas ref={canvas} className="gr-table" data-on={shown === 'ready' || undefined} aria-hidden="true" />
        {stage.is !== 'review' && (
        <div className="gr study-frame">
        <div className="study gr-stage" data-stage={stage.is} data-flat={shown === 'flat' || undefined}>
          <div className="study-stage" ref={region}>
            {shown === 'flat' && <StudyBoard fen={board.fen} orientation={board.side} lastMove={board.last} shapes={[]} badge={null} stamped={false} cp={checking ? progress.scores.at(-1) ?? 0 : null} words={checking ? 'Being checked' : null} />}
          </div>

          <div className="gr-panel" ref={panel}>
            {stage.is === 'paste' && (
              <>
                <button type="button" className="gr-back" onClick={() => { setPasted(null); go({ at: 'start' }) }}><ChevronLeft size={18} aria-hidden />Use a username</button>
                {pasted ? (
                  <>
                    <h1 data-heading tabIndex={-1}>Which side were you?</h1>
                    <div className="gr-sides">
                      {(['white', 'black'] as const).map(c => (
                        <button key={c} type="button" onClick={() => { const game = fromPgn(pasted.pgn, c, pasted.from); setPasted(null); setText(''); void check(game) }}>
                          <i data-side={c} aria-hidden /><span>{c === 'white' ? 'White' : 'Black'}</span><strong>{pastedPlayers(pasted.pgn)[c]}</strong>
                        </button>
                      ))}
                    </div>
                    <button type="button" className="gr-quiet" onClick={() => setPasted(null)}>Paste a different game</button>
                  </>
                ) : (
                  <form onSubmit={readPaste} className="gr-paste">
                    <h1 data-heading tabIndex={-1}><label htmlFor="gr-pgn">Paste a game</label></h1>
                    <p id="gr-pgn-help">A PGN from anywhere, or a link to a Lichess game.</p>
                    <textarea id="gr-pgn" value={text} onChange={e => { setText(e.target.value); setError(null) }} spellCheck={false} aria-describedby={error ? 'gr-pgn-help gr-error' : 'gr-pgn-help'} aria-invalid={!!error || undefined}
                      placeholder="1. e4 e5 2. Nf3 Nc6 …" />
                    {error && <ErrorNote text={error} />}
                    <button type="submit" className="gr-primary">Continue</button>
                  </form>
                )}
              </>
            )}

            {(stage.is === 'looking' || stage.is === 'games') && (
              <>
                <button type="button" className="gr-back" onClick={() => go({ at: 'start' })}><ChevronLeft size={18} aria-hidden />Another player</button>
                <h1 data-heading tabIndex={-1}>{stage.is === 'games' ? 'Choose a game' : `Finding ${stage.name}’s games`}</h1>
                {stage.is === 'games' && ageLine(stage.asOf, Date.now()) && <p className="gr-age">{ageLine(stage.asOf, Date.now())}</p>}
                {stage.is === 'games' ? (
                  <ul className="gr-games">
                    {stage.games.map((g, i) => (
                      <li key={g.id ?? i}>
                        <button type="button" onPointerEnter={e => { if (e.pointerType === 'mouse') rest(g) }} onPointerLeave={() => rest(null)} onFocus={() => setPointed(g)} data-on={g === over || undefined}
                          onClick={() => g.id && go({ at: 'game', site: stage.site, name: stage.name, id: g.id })}>
                          <span className="gr-result" data-result={g.result ?? undefined}><span aria-hidden>{g.result ? RESULT[g.result][0] : '?'}</span><span className="sr-only">{g.result ? `${RESULT[g.result][1]} against ` : 'Against '}</span></span>
                          <span className="gr-who"><strong>{g.opponent}</strong>{g.opponentRating && <span> {g.opponentRating}</span>}</span>
                          <span className="gr-when">{day(g.playedAt)}</span>
                          <span className="gr-opening">{g.opening ?? 'Opening not named'}</span>
                          <span className="gr-clock">{formatTimeControl(g.timeControl)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : <ul className="gr-games" aria-hidden>{Array.from({ length: 6 }, (_, i) => <li key={i} className="gr-blank" />)}</ul>}
              </>
            )}

            {checking && (
              <div className="gr-checking">
                <header className="study-head">
                  <h1 data-heading tabIndex={-1}>vs {checking.opponent}</h1>
                  {checking.opening && <p>{checking.opening}</p>}
                </header>
                {error ? (
                  <>
                    <ErrorNote text={error} />
                    <button type="button" className="gr-primary" onClick={() => void check(checking)}>Try again</button>
                  </>
                ) : (
                  <>
                    <div className="study-line" aria-hidden>
                      <div className="line-plot gr-plot">
                        <svg viewBox={`0 0 ${Math.max(1, steps.length)} 100`} preserveAspectRatio="none">
                          <path className="line-area" d={trackArea(line, 100)} />
                          <path className="line-level" d={`M0 50 H${steps.length}`} />
                          <path className="line-path" d={trackPath(line, 100)} />
                        </svg>
                        <span className="line-head" style={{ transform: `translateX(${plyX(worst ? worst.step + 1 : done, steps.length)}%)` }} />
                        {slips.map(({ step, cost }) => (
                          <span key={step} className="line-mark" data-kind={cost >= 20 ? 'blunder' : 'mistake'} data-on={worst?.step === step || undefined}
                            style={{ left: `${plyX(step + 1, steps.length)}%`, top: `${valueY(positionValue(progress.scores[step], checking.color), 100)}%` }} />
                        ))}
                      </div>
                    </div>
                    <p className="gr-status" role="status">{done === 0 ? 'Starting the engine' : progress.again ? 'Looking again at the costliest moves' : 'Checking every move'}</p>
                    <p className="gr-move" aria-hidden>{worst && steps[worst.step] ? moveLabel(worst.step + 1, steps[worst.step].san) : steps[done - 1] && !progress.again ? `Move ${Math.ceil(done / 2)} of ${Math.ceil(steps.length / 2)}` : '\u00a0'}</p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        </div>
        )}
      </div>
      )}

      {result && (
        <>
          <div className="gr gr-review" ref={review} data-arriving={arriving || undefined}>
            <GameStudy key={`${result.game.site}-${result.game.id}-${result.game.color}`} {...result.review.props} guest askBetterMove={result.review.better} initialChainRootPly={result.at} />
          </div>
          <Close ready id="gr-next-title" title={example ? 'Now try one of yours' : 'Find the mistakes you repeat'}>
            <p>{example ? 'Enter your Chess.com or Lichess username, or paste a game. It’s free and needs no account.'
              : 'One game can’t show you a habit. Chessics can check your last 10 games together, free and without an account.'}</p>
            {error && <ErrorNote text={error} />}
            <button type="button" className="gr-primary" onClick={example ? own : ten}>{example ? 'Review your own game' : player ? 'Check your last 10 games' : 'Check 10 games'}</button>
          </Close>
        </>
      )}
    </>
  )
}

function ErrorNote({ text }: { text: string }) {
  return (
    <p id="gr-error" role="alert" className="gr-error">
      <CircleAlert size={18} strokeWidth={2} aria-hidden /><span>{text}</span>
    </p>
  )
}

function Bar({ solid, tall, children }: { solid: boolean; tall: boolean; children: React.ReactNode }) {
  return (
    <header className="gr-bar" data-app-bar data-solid={solid || undefined} data-tall={tall || undefined}>
      <Link href="/" className="font-logo" aria-label="Chessics home">chessics</Link>
      <nav aria-label="Main navigation">{children}</nav>
    </header>
  )
}

function Back({ game, go }: { game: SoloGame; go: (route: SoloRoute) => void }) {
  const from = game.site && game.player ? { at: 'games', site: game.site, name: game.player } as const : null
  return (
    <button type="button" className="gr-back" onClick={() => go(from ?? { at: 'start' })}>
      <ChevronLeft size={18} aria-hidden /><span className="gr-long">{from ? 'Your games' : 'Another game'}</span><span className="gr-short">{from ? 'Games' : 'Back'}</span>
    </button>
  )
}
