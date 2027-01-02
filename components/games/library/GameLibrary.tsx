'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import GamesLibraryClient, { type GameRow } from '@/components/workbench/GamesLibraryClient'
import { PLATFORM_LABEL, type AccountPlatform } from '@/lib/accounts/rules'
import { countNoun } from '@/lib/count-noun'
import { mergeGames, newGameIds, OVERLAP_MS } from '@/lib/games/library'
import { noteVisit } from '@/lib/games/library-visit'
import type { GameReplay } from '@/lib/games/replay'
import type { LibraryGame } from '@/lib/games/read-accuracy'
import ConnectAccount from './ConnectAccount'
import RankLoader from './RankLoader'
import { useLiveImport, type ImportState } from './use-live-import'
import './library.css'

const siteNames = (sites: readonly AccountPlatform[]) => sites.map((s) => PLATFORM_LABEL[s]).join(' and ')

export function importLine(state: ImportState, firstImport: boolean, now: number = Date.now()): string | null {
  const from = 'sites' in state && state.sites.length > 0 ? siteNames(state.sites) : null
  switch (state.phase) {
    case 'idle':
      return null
    case 'checking':
      return firstImport ? `Getting your games${from ? ` from ${from}` : ''}` : `Checking ${from ?? 'for new games'}`
    case 'done': {
      if (state.stopped?.length) return `${siteNames(state.stopped)} stopped partway`
      if (state.more) return 'More games are on their way'
      const list = state.asOf ? Math.floor((now - state.asOf) / 60_000) : 0
      if (list >= 3 && list < 30) return `Chess.com last updated ${list} min ago`
      const minutes = Math.floor((now - state.at) / 60_000)
      return minutes < 1 ? 'Checked just now' : minutes < 60 ? `Checked ${minutes} min ago` : 'Checked over an hour ago'
    }
    case 'failed':
      if (state.missing) return `${from ?? 'The chess site'} has no account by your name now`
      return from ? `${from} ${state.sites.length > 1 ? 'aren’t' : 'isn’t'} sending games right now` : 'The check for new games failed'
  }
}

const reading = () => window.scrollY > 160 || document.querySelector('.lib-list:hover, .lib-main:focus-within') !== null

const NOBODY: ReadonlySet<string> = new Set()

export default function GameLibrary({ games, live, now, switcher, lookup, example, account }: {
  games: GameRow[]
  live: boolean
  now: number
  switcher?: React.ReactNode
  lookup?: React.ReactNode
  example?: GameReplay | null
  account?: string
}) {
  const router = useRouter()
  const [arrived, setArrived] = useState<GameRow[]>([])
  const [firstImport] = useState(games.length === 0)
  const [openedAt] = useState(() => games.reduce((max, g) => Math.max(max, g.played_at ? Date.parse(g.played_at) : 0), 0))
  const [seen, setSeen] = useState<number | null>(null)
  useEffect(() => {
    const since = noteVisit(account)
    if (!firstImport) setSeen(since)
    const leaving = () => {
      if (document.visibilityState === 'hidden') noteVisit(account)
    }
    document.addEventListener('visibilitychange', leaving)
    return () => document.removeEventListener('visibilitychange', leaving)
  }, [firstImport, account])

  const [held, setHeld] = useState<ReadonlySet<string>>(NOBODY)
  const onGames = useCallback((rows: LibraryGame[]) => {
    setArrived((was) => [...was, ...rows.map((g) => ({ ...g, evaluated: false, overall_accuracy: null }))])
    if (firstImport || !reading()) return
    const top = rows.filter((g) => g.played_at && Date.parse(g.played_at) > openedAt - OVERLAP_MS).map((g) => g.id)
    if (top.length > 0) setHeld((was) => new Set([...Array.from(was), ...top]))
  }, [firstImport, openedAt])
  const { state, check } = useLiveImport({ enabled: live, onGames, onStored: () => router.refresh() })

  const merged = useMemo(() => mergeGames(games, arrived), [games, arrived])
  const all = useMemo(() => (held.size === 0 ? merged : merged.filter((g) => !held.has(g.id))), [merged, held])
  const newIds = useMemo(
    () => (firstImport ? NOBODY : newGameIds(merged, new Set(arrived.map((g) => g.id)), openedAt, seen)),
    [firstImport, merged, arrived, openedAt, seen],
  )
  const analyzed = all.filter((g) => g.is_analyzed && g.evaluated).length

  const [clock, setClock] = useState(now)
  const settled = state.phase === 'done'
  useEffect(() => {
    setClock(Date.now())
    if (!settled) return
    const t = setInterval(() => setClock(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [settled, state])
  const line = importLine(state, firstImport, clock)
  const checking = state.phase === 'checking'

  const title = useRef<HTMLHeadingElement>(null)
  const filled = all.length > 0
  useEffect(() => {
    if (firstImport && filled && document.activeElement === document.body) title.current?.focus({ preventScroll: true })
  }, [firstImport, filled])

  const heading = (news: React.ReactNode) => (
    <div className="collection-heading lib-heading">
      <h1 ref={title} tabIndex={-1} className="editorial-title">Game library</h1>
      {lookup && <div className="collection-actions">{lookup}</div>}
      {filled && (
        <div className="lib-status" data-news={news ? '' : undefined} data-phase={state.phase}>
          <p>{countNoun(all.length, 'game')} · {analyzed} analyzed</p>
          {live && (
            <button
              type="button"
              className="lib-check"
              data-phase={state.phase}
              aria-disabled={checking || undefined}
              onClick={() => {
                if (!checking) void check()
              }}
            >
              {checking ? <RankLoader /> : <RefreshCw size={13} aria-hidden />}
              <span key={state.phase} className="lib-check-line">{line ?? 'Check for new games'}</span>
              {state.phase === 'failed' && <span className="lib-check-retry">Try again</span>}
              {state.phase === 'done' && <span className="sr-only">. Check again</span>}
            </button>
          )}
          {news}
        </div>
      )}
      {switcher && <div className="lib-switcher">{switcher}</div>}
    </div>
  )

  if (filled) {
    return (
      <GamesLibraryClient
        games={all}
        newIds={newIds}
        now={now}
        heading={heading}
        held={held.size}
        justFilled={firstImport && settled}
        onShowHeld={() => {
          setHeld(NOBODY)
          window.scrollTo({ top: 0 })
        }}
        notice={state.phase === 'done' && state.found > 0 ? `${countNoun(state.found, 'new game')}.` : state.phase === 'failed' ? `${line}.` : ''}
      />
    )
  }
  return (
    <>
      {heading(null)}
      {live ? (
        <ConnectAccount
          onConnect={check}
          fetching={checking && state.sites.length > 0 ? line : null}
          nothingFound={state.phase === 'done'}
          example={example ?? null}
        />
      ) : (
        <div className="lib-connect">
          <h2>No games yet.</h2>
          <p>Add your Chess.com or Lichess username and analyze your last games.</p>
          <Link href="/analyze" className="editorial-action">Analyze my games</Link>
        </div>
      )}
    </>
  )
}
