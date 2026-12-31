'use client'

import { CONFIRM_EMAIL_CODE } from '@/lib/auth/confirm-rule'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import type { LibraryGame } from '@/lib/games/read-accuracy'
import { limitMessage, failureMessage } from '@/lib/ratelimit-message'
import { formatTimeControl } from '@/lib/review/time-control'
import { countNoun } from '@/lib/count-noun'
import { createStatusPoller, pacedTick, POLL_INTERVAL_MS } from '@/lib/sync/poll'
import { elapsedLabel, nextRowJob, rowJobAnnouncement, rowJobLabel, rowJobStep, STATUS_LOST_LABEL, type RowJob } from '@/lib/games/analyze-job'
import { libraryNews } from '@/lib/games/library-news'
import { forgetJob, rememberedJobs, rememberJob } from '@/lib/games/remembered-jobs'
import { tellAnalysisDone } from '@/lib/settings/notify'
import { openingFamily } from '@/lib/games/player-lookup'
import { filterGames, libraryGroups, type ColorFilter, type ResultFilter } from '@/lib/games/library'
import OptionPicker from '@/components/ui/OptionPicker'
import AnalysisSteps, { analysisStep } from '@/components/games/library/AnalysisSteps'
import ResultBadge from '@/components/games/library/ResultBadge'
import RankLoader from '@/components/games/library/RankLoader'
import ReplayBoard from '@/components/games/library/ReplayBoard'
import SelectedGame from '@/components/games/library/SelectedGame'
import SlidingTabs from '@/components/games/library/SlidingTabs'
import { loadReplays, useReplay } from '@/components/games/library/replays'
import { useGlide } from '@/components/games/library/use-glide'
import '@/components/games/library/library.css'

const RETRY_LABEL = "Couldn't queue, retry"
const problemLine = (label: string) => `${label.replace(/, retry$/, '')}.`.replace('..', '.')
export const NOT_STANDARD_LABEL = "Variant, can't analyze"

export interface GameRow extends LibraryGame {
  evaluated?: boolean
  overall_accuracy?: number | null
}

interface Props {
  games: GameRow[]
  newIds?: ReadonlySet<string>
  now?: number | null
  notice?: string
  heading?: (news: React.ReactNode) => React.ReactNode
  held?: number
  onShowHeld?: () => void
  justFilled?: boolean
}

const PLATFORM_NAME = { chess_com: 'Chess.com', lichess: 'Lichess', upload: 'Uploaded' } as const

const BOARD_BESIDE = '(min-width: 1100px)'

const ANALYZE_NEW_MAX = 5

const RESULTS = [{ value: 'all', label: 'All' }, { value: 'win', label: 'Wins' }, { value: 'loss', label: 'Losses' }, { value: 'draw', label: 'Draws' }] as const
const COLORS = [{ value: 'all', label: 'Both colors' }, { value: 'white', label: 'White' }, { value: 'black', label: 'Black' }] as const

const ROWS_PER_PAGE = 50
const REPLAY_BLOCK = 12
const ROW_STOPS = 'a.games-row, div.games-row :is(a, button)'

function Placeholder({ words }: { words?: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      {words && <span className="sr-only">{words}</span>}
    </>
  )
}

function RowWait({ game, board, children }: { game: GameRow; board: boolean; children: React.ReactNode }) {
  const replay = useReplay(board ? game.id : null)
  useEffect(() => {
    if (board) void loadReplays([game.id])
  }, [game.id, board])
  return (
    <div className="games-cell-progress">
      {board && replay !== null && <ReplayBoard replay={replay ?? null} orientation={game.user_color ?? 'white'} waiting controls={false} />}
      {children}
    </div>
  )
}

const NONE: ReadonlySet<string> = new Set()

export default function GamesLibraryClient({ games, newIds = NONE, now: today = null, notice = '', heading, held = 0, onShowHeld, justFilled = false }: Props) {
  const timeZone = useDisplayTimeZone()
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all')
  const [colorFilter, setColorFilter] = useState<ColorFilter>('all')
  const [search, setSearch] = useState('')
  const [familyFilter, setFamilyFilter] = useState<string>('all')
  const families = useMemo(() => {
    const counts = new Map<string, number>()
    for (const g of games) {
      const f = openingFamily(g.opening_name ?? null)
      if (f) counts.set(f, (counts.get(f) ?? 0) + 1)
    }
    return Array.from(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([family, count]) => ({ family, count }))
  }, [games])
  const [queuing, setQueuing] = useState<ReadonlySet<string>>(new Set())
  const [jobs, setJobs] = useState<Map<string, RowJob>>(new Map())
  const timers = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map())
  const [rowProgress, setRowProgress] = useState<Map<string, { startedAt: number; progress: number | null; endedAt?: number }>>(new Map())
  const [now, setNow] = useState(() => Date.now())
  const router = useRouter()
  const [failedIds, setFailedIds] = useState<Map<string, string>>(new Map())
  const [announcement, setAnnouncement] = useState('')
  const focusedButton = useRef<string | null>(null)
  const pendingFocus = useRef<string | null>(null)

  const announce = useCallback(
    (gameId: string, job: RowJob) => {
      const opponent = games.find((g) => g.id === gameId)?.opponent_username || null
      setAnnouncement(rowJobAnnouncement(opponent, job))
    },
    [games]
  )

  useEffect(() => {
    const id = pendingFocus.current
    if (!id) return
    const el = document.querySelector<HTMLElement>(`[data-focus-game="${CSS.escape(id)}"]`)
    if (!el) return
    const active = document.activeElement
    if (active && active !== document.body && active !== el) {
      pendingFocus.current = null
      return
    }
    el.focus({ preventScroll: true })
    if (el.classList.contains('games-grid')) pendingFocus.current = null
  })

  const filtered = useMemo(
    () => filterGames(games, { result: resultFilter, color: colorFilter, family: familyFilter, search }),
    [games, resultFilter, colorFilter, familyFilter, search],
  )
  const clearFilters = () => {
    setResultFilter('all')
    setColorFilter('all')
    setFamilyFilter('all')
    setSearch('')
  }

  const [limit, setLimit] = useState(ROWS_PER_PAGE)
  const more = useRef<HTMLButtonElement>(null)
  const hasMore = filtered.length > limit
  useEffect(() => {
    if (!hasMore || !more.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        setLimit(limit + ROWS_PER_PAGE)
      }
    }, { rootMargin: '600px 0px' })
    observer.observe(more.current)
    return () => observer.disconnect()
  }, [hasMore, limit])

  const [beside, setBeside] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia?.(BOARD_BESIDE)
    if (!mq) return
    const update = () => setBeside(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  const [pointedId, setPointedId] = useState<string | null>(null)
  const [keptId, setKeptId] = useState<string | null>(null)
  const rest = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const nextId = useRef<string | null>(null)
  useEffect(() => () => clearTimeout(rest.current), [])
  const byId = (id: string | null) => (id ? filtered.find((g) => g.id === id) : undefined)
  const selected = byId(pointedId) ?? byId(keptId) ?? filtered[0] ?? null
  const selectedId = selected?.id ?? null
  const point = (id: string, wait: number) => {
    clearTimeout(rest.current)
    if (!beside) return
    nextId.current = id
    rest.current = setTimeout(() => setPointedId(id), wait)
  }
  const keep = (id: string) => {
    clearTimeout(rest.current)
    setKeptId(id)
    setPointedId(null)
  }
  const crossing = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !nextId.current || e.movementX <= Math.abs(e.movementY) * 0.35) return
    point(nextId.current, 240)
  }
  useEffect(() => {
    if (!beside || !selectedId) return
    const at = filtered.findIndex((g) => g.id === selectedId)
    const from = at - (at % REPLAY_BLOCK)
    void loadReplays(filtered.slice(from, from + 2 * REPLAY_BLOCK).map((g) => g.id))
  }, [beside, selectedId, filtered])

  const onKeys = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (e.key === 'ArrowRight' && beside) {
      const play = document.querySelector<HTMLElement>('.lib-side .lib-replay-play')
      if (!play) return
      e.preventDefault()
      return play.focus()
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const stops = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(ROW_STOPS))
    const at = stops.indexOf(document.activeElement as HTMLElement)
    const to = at < 0 ? undefined : stops[at + (e.key === 'ArrowDown' ? 1 : -1)]
    if (!to) return
    e.preventDefault()
    to.focus()
  }

  const days = useMemo(() => libraryGroups(filtered, timeZone, today), [filtered, timeZone, today])
  const manySites = useMemo(() => new Set(games.map((g) => g.platform)).size > 1, [games])
  const list = useRef<HTMLDivElement>(null)
  useGlide(list, search)
  const shortDay = useMemo(() => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone }), [timeZone])
  const [opening, setOpening] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setOpening(false), 900)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (notice) setAnnouncement(notice)
  }, [notice])

  useEffect(() => {
    const running = timers.current
    return () => running.forEach((t) => clearInterval(t))
  }, [])

  const anyRunning = Array.from(jobs.values()).some((j) => j.phase === 'starting' || j.phase === 'analyzing')
  useEffect(() => {
    if (!anyRunning) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [anyRunning])

  useEffect(() => {
    const title = document.title
    const back = () => {
      if (!document.hidden && document.title !== title) document.title = title
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])

  const stopWatching = (gameId: string) => {
    const t = timers.current.get(gameId)
    if (t) clearInterval(t)
    timers.current.delete(gameId)
  }

  const [fresh, setFresh] = useState<ReadonlySet<string>>(NONE)
  const settle = (id: string) =>
    setFresh((was) => {
      if (!was.has(id)) return was
      const next = new Set(was)
      next.delete(id)
      return next
    })

  const setJob = useCallback(
    (gameId: string, job: RowJob) => {
      if (job.phase === 'done') {
        if (document.hidden) document.title = 'Review ready · Chessics'
        setFresh((was) => new Set(was).add(gameId))
        setRowProgress((was) => {
          const p = was.get(gameId)
          return p ? new Map(was).set(gameId, { ...p, endedAt: Date.now() }) : was
        })
      }
      if (job.phase === 'done' && focusedButton.current === gameId) pendingFocus.current = gameId
      if (job.phase === 'done' || job.phase === 'failed') forgetJob(gameId)
      setJobs((prev) => new Map(prev).set(gameId, job))
      announce(gameId, job)
    },
    [announce]
  )

  const watchJob = (gameId: string, jobId: string, startedAt = Date.now()) => {
    stopWatching(gameId)
    let current: RowJob = { phase: 'starting', jobId }
    setJob(gameId, current)
    setRowProgress((prev) => new Map(prev).set(gameId, { startedAt, progress: null }))
    rememberJob(gameId, jobId, startedAt)
    const tick = createStatusPoller<{ status?: unknown; progress?: unknown }>({
      fetchStatus: () => fetch(`/api/sync/status?jobId=${encodeURIComponent(jobId)}`),
      onStatus: (body) => {
        if (typeof body.progress === 'number') {
          const p = body.progress
          setRowProgress((prev) => {
            const was = prev.get(gameId)
            return was && was.progress === p ? prev : new Map(prev).set(gameId, { startedAt: was?.startedAt ?? Date.now(), progress: p })
          })
        }
        const next = nextRowJob(current, body)
        if (!next) return
        current = next
        setJob(gameId, next)
        if (next.phase === 'done') {
          stopWatching(gameId)
          router.refresh()
          tellAnalysisDone({ title: 'Your review is ready', body: 'Open it from your games.', href: `/games/${gameId}/review` })
          return 'stop'
        } else if (next.phase === 'failed') {
          stopWatching(gameId)
          return 'stop'
        }
      },
      onGiveUp: () => {
        stopWatching(gameId)
        current = { phase: 'failed', label: STATUS_LOST_LABEL }
        setJob(gameId, current)
      },
    })
    void tick()
    timers.current.set(gameId, setInterval(pacedTick(tick), POLL_INTERVAL_MS))
  }

  const [batch, setBatch] = useState<readonly string[]>([])

  useEffect(() => {
    const under: string[] = []
    for (const { gameId, jobId, startedAt } of rememberedJobs()) {
      const game = games.find((g) => g.id === gameId)
      if (game && !game.is_analyzed) {
        watchJob(gameId, jobId, startedAt)
        under.push(gameId)
      }
      else if (game) forgetJob(gameId)
    }
    if (under.length > 0) setBatch(under)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sending = useRef(new Set<string>())
  const follow = (ids: readonly string[]) => {
    const going = batch.some((id) => sending.current.has(id) || timers.current.has(id))
    setBatch(going ? [...batch.filter((id) => !ids.includes(id)), ...ids] : ids)
  }
  const [limited, setLimited] = useState<string | null>(null)
  const limitEnds = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(limitEnds.current), [])
  const handleAnalyze = async (gameId: string, alone = true): Promise<boolean> => {
    if (sending.current.has(gameId)) return false
    sending.current.add(gameId)
    setQueuing((prev) => new Set(prev).add(gameId))
    try {
      const res = await fetch('/api/analyze/game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId }),
      })
      const ok = res.ok
      const data = await res.json().catch(() => null)
      const jobId = ok ? data?.jobId : undefined
      if (typeof jobId === 'string') watchJob(gameId, jobId)
      let refused: string | null = null
      if (!ok) {
        refused = res.status === 422 ? NOT_STANDARD_LABEL : failureMessage(res.status, RETRY_LABEL)
        refused = limitMessage(data?.error, Number(res.headers.get('Retry-After'))) ?? refused
      }
      if (data?.error === CONFIRM_EMAIL_CODE) {
        refused = 'Confirm your email to analyze more today.'
        router.push(`/analyze?error=${CONFIRM_EMAIL_CODE}&game=${gameId}`)
      }
      const atLimit = res.status === 429 || res.status === 403
      setLimited(atLimit ? refused : null)
      clearTimeout(limitEnds.current)
      if (atLimit) {
        const wait = Number(res.headers.get('Retry-After')) || 60
        limitEnds.current = setTimeout(() => setLimited(null), Math.min(wait, 86_400) * 1000)
        setBatch((was) => was.filter((id) => id !== gameId))
      }
      setFailedIds((prev) => {
        const next = new Map(prev)
        if (refused === null || (atLimit && !alone)) next.delete(gameId)
        else next.set(gameId, refused)
        return next
      })
      if (refused !== null) announce(gameId, { phase: 'failed', label: refused })
      return refused === null
    } catch {
      setFailedIds((prev) => new Map(prev).set(gameId, RETRY_LABEL))
      announce(gameId, { phase: 'failed', label: RETRY_LABEL })
      return false
    } finally {
      sending.current.delete(gameId)
      setQueuing((prev) => {
        const next = new Set(prev)
        next.delete(gameId)
        return next
      })
    }
  }

  const filled = justFilled && jobs.size === 0 && queuing.size === 0 && failedIds.size === 0
  const waitingNew = games.filter(
    (g) => (filled || newIds.has(g.id)) && !g.is_analyzed && !batch.includes(g.id) && !jobs.has(g.id) && !failedIds.has(g.id) && !queuing.has(g.id),
  )
  const analyzeAll = async (ids: readonly string[]) => {
    if (ids.length === 0 || ids.some((id) => sending.current.has(id))) return
    follow(ids)
    setQueuing((was) => new Set([...Array.from(was), ...ids]))
    keep(ids[0])
    for (let i = 0; i < ids.length; i++) {
      if (await handleAnalyze(ids[i], false)) continue
      const left = ids.slice(i + 1)
      setQueuing((was) => new Set(Array.from(was).filter((id) => !left.includes(id))))
      setBatch((was) => was.filter((id) => !left.includes(id)))
      return
    }
  }

  const elapsedOf = (id: string) => {
    const p = rowProgress.get(id)
    return p ? (p.endedAt ?? now) - p.startedAt : 0
  }

  const followed = batch.flatMap((id) => {
    const g = games.find((x) => x.id === id)
    if (!g) return []
    const phase = jobs.get(id)?.phase
    const state = g.is_analyzed || phase === 'done' ? 'ready' : !queuing.has(id) && (failedIds.has(id) || phase === 'failed') ? 'failed' : 'running'
    return [{ id, opponent: g.opponent_username, state } as const]
  })
  const stepOf = (id: string) => {
    const phase = jobs.get(id)?.phase
    return phase === 'analyzing' ? analysisStep(rowJobStep(phase, rowProgress.get(id)?.progress ?? null).percent) + 1 : 1
  }
  const news = libraryNews({
    followed,
    step: followed.length === 1 ? stepOf(followed[0].id) : 1,
    filled,
    held,
    waiting: waitingNew.map((g) => ({ id: g.id, opponent: g.opponent_username })),
    refused: limited,
    max: ANALYZE_NEW_MAX,
  })
  const newsKind = news?.kind
  const newsSince = useRef(0)
  useEffect(() => {
    newsSince.current = Date.now()
  }, [newsKind])
  const pressNews = () => {
    if (!news || Date.now() - newsSince.current < 500) return
    if (news.kind === 'held' || (news.kind !== 'ready' && news.ids.some((id) => !byId(id)))) clearFilters()
    if (news.kind === 'held') onShowHeld?.()
    if (news.kind === 'offer' || news.kind === 'failed') void analyzeAll(news.ids)
    if (news.kind === 'ready') router.push(`/games/${news.ids[0]}/review`)
  }
  const newsLine = news && (
    <div className="lib-new" data-kind={news.kind}>
      <p>{news.kind === 'busy' && <RankLoader />}<span>{news.text}</span></p>
      {news.label && <button type="button" className="editorial-secondary" aria-disabled={news.kind === 'busy' || undefined} onClick={pressNews}>{news.label}</button>}
      {news.kind === 'ready' && (
        <button
          type="button"
          className="lib-new-close"
          aria-label="Dismiss"
          onClick={() => {
            setBatch([])
            document.querySelector<HTMLElement>('.lib-check')?.focus({ preventScroll: true })
          }}
        >
          <X size={15} aria-hidden />
        </button>
      )}
    </div>
  )
  const selectedJob = selected ? jobs.get(selected.id) : undefined
  const selectedProblem = (selected && failedIds.get(selected.id)) ?? (selectedJob?.phase === 'failed' ? selectedJob.label : undefined)
  const firstWait = beside ? undefined : filtered.find((g) => ['starting', 'analyzing'].includes(jobs.get(g.id)?.phase ?? ''))?.id

  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersOn = [resultFilter, colorFilter, familyFilter].filter((f) => f !== 'all').length

  let index = 0
  return (
    <>
    {heading ? heading(newsLine) : newsLine}
    <div className="lib-layout" onPointerLeave={() => {
      clearTimeout(rest.current)
      if (keptId) setPointedId(null)
    }}>
      <p role="status" className="sr-only">{announcement}</p>
      <div className="lib-main">
        <div className="lib-filters">
          <label className="lib-search">
            <Search size={14} aria-hidden />
            <span className="sr-only">Search by opponent or opening</span>
            <input
              type="text"
              value={search}
              placeholder="Opponent or opening"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearch('')
              }}
            />
            {search && (
              <button type="button" aria-label="Clear the search" onClick={() => setSearch('')}>
                <X size={14} aria-hidden />
              </button>
            )}
          </label>
          <button type="button" className="lib-filter-toggle" aria-expanded={filtersOpen} aria-controls="lib-filter-set" onClick={() => setFiltersOpen(!filtersOpen)}>
            <SlidersHorizontal size={14} aria-hidden />
            Filter{filtersOn > 0 && <span> {filtersOn}<span className="sr-only"> on</span></span>}
          </button>
          <div id="lib-filter-set" className="lib-filter-set" data-open={filtersOpen ? '' : undefined}>
          <SlidingTabs label="Filter by result" value={resultFilter} options={RESULTS} onChange={setResultFilter} />
          <OptionPicker label="Filter by color" value={colorFilter} emphasised={colorFilter !== 'all'} onChange={setColorFilter} options={COLORS} />
          {families.length > 0 && (
            <OptionPicker
              label="Filter by opening"
              value={familyFilter}
              emphasised={familyFilter !== 'all'}
              onChange={setFamilyFilter}
              options={[
                { value: 'all', label: 'All openings' },
                ...families.map((f) => ({ value: f.family, label: f.family, detail: String(f.count) })),
              ]}
            />
          )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="lib-nothing">
            <p>No games match.</p>
            <button type="button" className="editorial-secondary" onClick={clearFilters}>Show all games</button>
          </div>
        ) : (
          <div ref={list} className="lib-list" data-opening={opening ? '' : undefined} onPointerMove={crossing} onKeyDown={onKeys}>
            <div className="games-grid games-head">
              <span className="lib-count">{filtered.length < games.length && `${filtered.length} of ${countNoun(games.length, 'game')}`}<span className="lib-keys"> {filtered.length < games.length && '· '}↑ ↓ to move{beside && ', → for the board'}</span></span>
              <span aria-hidden="true">Time</span>
              <span aria-hidden="true">Accuracy</span>
            </div>
            {days.map((day) => {
              if (index >= limit) return null
              return (
                <section key={day.key} aria-label={day.label}>
                  <h2 className="lib-day" data-glide={`day ${day.key}`}>
                    {day.label}
                    {day.tally && <span>{day.tally}</span>}
                  </h2>
                  {day.games.slice(0, limit - index).map((game) => {
                    const position = index++
                    const job = jobs.get(game.id)
                    const clock = formatTimeControl(game.time_control)
                    const problem = failedIds.get(game.id) ?? (job?.phase === 'failed' ? job.label : undefined)
                    const isBeingAnalyzed = queuing.has(game.id)
                    const running = isBeingAnalyzed || job?.phase === 'starting' || job?.phase === 'analyzing'
                    const rowProps = {
                      'data-glide': game.id,
                      'data-selected': beside && game.id === selectedId ? '' : undefined,
                      'data-kept': beside && game.id === keptId ? '' : undefined,
                      'data-fresh': game.is_analyzed && fresh.has(game.id) ? '' : undefined,
                      onAnimationEnd: (e: React.AnimationEvent) => {
                        if (e.animationName === 'lib-sweep') settle(game.id)
                      },
                      style: { '--i': Math.min(position, 12) } as React.CSSProperties,
                      onPointerEnter: (e: React.PointerEvent) => {
                        if (e.pointerType === 'mouse') point(game.id, 90)
                      },
                      onPointerLeave: () => clearTimeout(rest.current),
                      onFocus: () => point(game.id, 0),
                    }

                    const cells = (
                      <>
                        <div className="games-cell-result"><ResultBadge result={game.result} /></div>

                        <div className="games-cell-who">
                          <p className="games-cell-opponent">
                            {game.opponent_username || <Placeholder words="Opponent unknown" />}
                            {game.opponent_rating_at_time != null && <span className="lib-rating"> {game.opponent_rating_at_time}</span>}
                            {newIds.has(game.id) && !game.is_analyzed && job?.phase !== 'done' && <span className="lib-new-tag">New</span>}
                          </p>
                          <p className="games-cell-opening">
                            {[
                              day.dated && game.played_at ? shortDay.format(Date.parse(game.played_at)) : null,
                              game.user_color === 'white' ? 'White' : game.user_color === 'black' ? 'Black' : null,
                              game.opening_name,
                              manySites || game.platform === 'upload' ? PLATFORM_NAME[game.platform] : null,
                            ].filter(Boolean).join(' · ')}
                            {clock && <span className="lib-sub-time"> · {clock}</span>}
                          </p>
                        </div>

                        <span className="games-cell-time">{clock}</span>

                        <span className="games-cell-accuracy" data-none={game.overall_accuracy == null ? '' : undefined}>
                          {game.overall_accuracy != null ? (
                            <>
                              {`${game.overall_accuracy.toFixed(0)}%`}
                              <span className="sr-only"> accuracy</span>
                            </>
                          ) : game.is_analyzed && game.evaluated === false ? 'Not analyzed' : null}
                        </span>

                        <div className="games-cell-action">
                          {game.is_analyzed ? (
                            <span className="games-review-link">Review<span aria-hidden="true"> →</span></span>
                          ) : job?.phase === 'done' ? (
                            <Link
                              href={`/games/${game.id}/review`}
                              prefetch={false}
                              data-focus-game={game.id}
                              className="lib-row-button"
                              data-ready=""
                            >
                              Review
                            </Link>
                          ) : (
                            <button
                              type="button"
                              className="lib-row-button"
                              onClick={() => {
                                if (running) return
                                keep(game.id)
                                follow([game.id])
                                void handleAnalyze(game.id)
                              }}
                              onFocus={() => {
                                focusedButton.current = game.id
                              }}
                              onBlur={() => {
                                if (focusedButton.current === game.id) focusedButton.current = null
                              }}
                              aria-disabled={running || undefined}
                              aria-describedby={problem ? `problem-${game.id}` : undefined}
                            >
                              {isBeingAnalyzed
                                ? 'Queuing…'
                                : job && (job.phase === 'starting' || job.phase === 'analyzing')
                                  ? rowJobLabel(job)
                                  : problem && problem !== limited ? 'Try again' : 'Analyze'}
                              {!running && (
                                <span className="sr-only"> the game against {game.opponent_username || 'an unknown opponent'}</span>
                              )}
                              {beside && game.id !== selectedId && !isBeingAnalyzed && running && <span aria-hidden="true" className="lib-row-elapsed">{elapsedLabel(elapsedOf(game.id))}</span>}
                            </button>
                          )}
                        </div>

                        {problem && !running && <p id={`problem-${game.id}`} className="lib-row-problem">{problemLine(problem)}</p>}

                        {job && (job.phase === 'starting' || job.phase === 'analyzing') && (
                          beside ? <span className="lib-row-light" aria-hidden="true" /> : (
                            <RowWait game={game} board={game.id === firstWait}>
                              <AnalysisSteps job={job} leave={game.id === firstWait} progress={rowProgress.get(game.id)?.progress ?? null} elapsedMs={elapsedOf(game.id)} />
                            </RowWait>
                          )
                        )}
                      </>
                    )

                    return game.is_analyzed ? (
                      <Link
                        key={game.id}
                        href={`/games/${game.id}/review`}
                        prefetch={false}
                        data-focus-game={game.id}
                        className="games-grid games-row"
                        {...rowProps}
                      >
                        {cells}
                      </Link>
                    ) : (
                      <div key={game.id} className="games-grid games-row" {...rowProps} onClick={beside ? () => keep(game.id) : undefined}>
                        {cells}
                      </div>
                    )
                  })}
                </section>
              )
            })}
            {hasMore && (
              <button ref={more} type="button" className="lib-more" onClick={() => setLimit(limit + ROWS_PER_PAGE)}>
                Show more games
              </button>
            )}
          </div>
        )}
      </div>

      <aside
        className="lib-side"
        aria-label="Selected game"
        onPointerEnter={() => clearTimeout(rest.current)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' && (e.key !== 'ArrowLeft' || e.target instanceof HTMLInputElement)) return
          const row = Array.from(list.current?.querySelectorAll<HTMLElement>('[data-glide]') ?? []).find((el) => el.dataset.glide === selectedId)
          const stop = row?.matches('a') ? row : row?.querySelector<HTMLElement>('a, button')
          if (stop) e.preventDefault()
          stop?.focus()
        }}
      >
        {!beside && <div className="lib-side-hold board-placeholder" />}
        {beside && selected && (
          <SelectedGame
            game={selected}
            job={jobs.get(selected.id)}
            problem={selectedProblem && selectedProblem !== limited ? problemLine(selectedProblem) : undefined}
            queuing={queuing.has(selected.id)}
            progress={rowProgress.get(selected.id)?.progress ?? null}
            elapsedMs={elapsedOf(selected.id)}
            fresh={fresh.has(selected.id)}
            onAnalyze={() => {
              keep(selected.id)
              follow([selected.id])
              void handleAnalyze(selected.id)
            }}
          />
        )}
      </aside>
    </div>
    </>
  )
}
