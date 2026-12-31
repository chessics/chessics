'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import OptionPicker from '@/components/ui/OptionPicker'
import { accountLabel, PLATFORM_LABEL, type AccountPlatform } from '@/lib/accounts/rules'
import { rememberJob } from '@/lib/games/remembered-jobs'
import { failureMessage, limitMessage, OWN_LIMIT_CODE } from '@/lib/ratelimit-message'
import type { Result } from '@/lib/supabase/types'
import ContactLink from '@/components/layout/ContactLink'
import { landingErrorMessage } from '@/lib/sync/poll'
import { useLimitNotice } from '@/lib/use-limit-notice'
import { prefersReducedMotion } from '@/lib/motion'
import { countNoun } from '@/lib/count-noun'
import { dateSpan, tally, type WaitingGame } from '@/lib/analyze/wall'
import { pref } from '@/lib/settings/store'
import { useDisplayTimeZone } from '@/lib/use-display-time-zone'
import { useWaitingGames } from './use-waiting-games'
import GameWall from './GameWall'
import ConfirmEmail, { type ConfirmReason } from './ConfirmEmail'
import { CONFIRM_EMAIL_CODE, CONFIRM_FROM } from '@/lib/auth/confirm-rule'
import { analyzeSession, BATCH_CHOICES, type AnalyzeFilter } from '@/lib/sync/analyze-session'
import '@/components/analyze/analyze.css'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'

export interface AnalyzeAccount {
  id: string
  platform: AccountPlatform
  username: string
}

const NO_GAMES: WaitingGame[] = []
const SMALLER = BATCH_CHOICES.filter((n) => n < CONFIRM_FROM).at(-1)!
const DAY_USED = 'Confirm your email to analyze more today.'
const CHECK_WAIT_MS = 4000
const AGAINST = { win: 'a win against', loss: 'a loss to', draw: 'a draw with' } as const

export default function AnalyzeForm({
  accounts,
  activeId,
  linked,
  waiting: storedCount,
  upNext: stored,
  older = false,
  live,
  calibrationLevel,
  errorCode,
  retryAt,
  email,
  confirmed: confirmedBefore,
  askedGame = null,
}: {
  accounts: AnalyzeAccount[]
  activeId: string | null
  linked: boolean
  waiting: Record<string, number>
  upNext: Record<string, WaitingGame[]>
  older?: boolean
  live: boolean
  calibrationLevel: number
  errorCode: string | null
  retryAt: string | null
  email: string
  confirmed: boolean
  askedGame?: string | null
}) {
  const router = useRouter()
  const { upNext, waiting, added, check } = useWaitingGames({ upNext: stored, waiting: storedCount, activeId, linked, live })
  const [accountId, setAccountId] = useState(activeId ?? accounts[0]?.id ?? '')
  const [platform, setPlatform] = useState<AccountPlatform>('chess_com')
  const [username, setUsername] = useState('')
  const [size, setSize] = useState<(typeof BATCH_CHOICES)[number]>(25)
  const [filter, setFilter] = useState<AnalyzeFilter>('rapid_blitz')
  useEffect(() => {
    setSize(Number(pref('batch')) as (typeof BATCH_CHOICES)[number])
    setFilter(pref('games'))
  }, [])
  const [confirmed, setConfirmed] = useState(confirmedBefore)
  const [confirming, setConfirming] = useState<{ reason: ConfirmReason; sendNow: boolean; gameId?: string } | null>(null)
  useEffect(() => {
    if (errorCode !== CONFIRM_EMAIL_CODE || confirmedBefore) return
    if (askedGame) return setConfirming({ reason: 'day', sendNow: false, gameId: askedGame })
    let asked: { batchSize?: unknown; older?: unknown } = {}
    try { asked = JSON.parse(localStorage.getItem('chessics_session') ?? '{}') ?? {} } catch {  }
    if (asked.older === true && !older) return router.replace(`/analyze?older=1&error=${CONFIRM_EMAIL_CODE}`)
    const n = BATCH_CHOICES.find((c) => c === asked.batchSize)
    if (n) setSize(n)
    setConfirming({ reason: n && n >= CONFIRM_FROM ? 'size' : 'day', sendNow: false })
  }, [errorCode, confirmedBefore, askedGame, older, router])
  const [starting, setStarting] = useState(false)
  const [problem, setProblem] = useState<string | null>(() => (limitMessage(errorCode, 0) || errorCode === CONFIRM_EMAIL_CODE ? null : landingErrorMessage(errorCode)))
  const limit = useLimitNotice(errorCode, retryAt, true)
  const nameField = useRef<HTMLInputElement>(null)
  const [nameMissing, setNameMissing] = useState(false)
  const [held, setHeld] = useState<Result | null>(null)
  const [pointed, setPointed] = useState<Result | null>(null)

  const account = accounts.find((a) => a.id === accountId) ?? null
  const noAccount = accounts.length === 0
  const count = account ? waiting[account.id] : undefined
  const timeZone = useDisplayTimeZone()
  const games = (account && upNext[account.id]) || NO_GAMES
  const batch = games.slice(0, size)
  const missing = Math.max(0, size - (count ?? 0))
  const site = PLATFORM_LABEL[account?.platform ?? platform]
  const results = tally(batch)
  const done = batch.filter((g) => g.analyzed).length
  const fresh = batch.length - done
  const newest = batch[0]
  const mark = [pointed, held].find((r) => r && results.some((t) => t.result === r)) ?? null
  useEffect(() => setHeld(null), [accountId])

  const [late, setLate] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setLate(true), CHECK_WAIT_MS)
    return () => clearTimeout(t)
  }, [])
  const settled = !live || noAccount || account?.id !== activeId || late || check.phase === 'done' || check.phase === 'failed'
  const unsettled = settled ? undefined : ''

  const arrived = account ? added[account.id] ?? 0 : 0
  const news = older
    ? 'Older games you haven’t analyzed yet.'
    : arrived > 0
      ? `${countNoun(arrived, 'new game')} added`
      : !live || account?.id !== activeId || check.phase === 'idle'
        ? 'Newer games are added when you start.'
        : check.phase === 'checking'
          ? `Checking ${site} for new games…`
          : check.phase === 'failed'
            ? `Couldn’t check ${site} for new games.`
            : 'No new games'

  async function analyzeOne(g: WaitingGame): Promise<string | null> {
    if (g.analyzed) {
      router.push(`/games/${g.id}/review`)
      return null
    }
    return analyzeGame(g.id)
  }

  async function analyzeGame(gameId: string): Promise<string | null> {
    const failed = 'Couldn’t start that game. Try again.'
    try {
      const res = await fetch('/api/analyze/game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId }),
      })
      const data = (await res.json().catch(() => null)) as { jobId?: string; error?: string } | null
      if (res.ok && data?.jobId) {
        rememberJob(gameId, data.jobId, Date.now())
        router.push('/games')
        return null
      }
      const limit = limitMessage(data?.error, Number(res.headers.get('Retry-After')))
      if (limit) return limit
      if (data?.error === CONFIRM_EMAIL_CODE) {
        setConfirming({ reason: 'day', sendNow: false, gameId })
        return DAY_USED
      }
      if (res.status === 422) return 'That game is a variant and can’t be analyzed.'
      return failureMessage(res.status, failed)
    } catch {
      return failed
    }
  }

  function start(e: React.FormEvent) {
    e.preventDefault()
    if (!confirming) void begin(confirmed)
  }

  async function afterConfirming() {
    const gameId = confirming?.gameId
    setConfirmed(true)
    setConfirming(null)
    if (gameId) setProblem(await analyzeGame(gameId))
    else void begin(true)
  }

  async function begin(mayBeBig: boolean) {
    if (starting || limit) return
    const who = account
      ? { username: account.username, platform: account.platform }
      : username.trim()
        ? { username: username.trim(), platform }
        : null
    if (!who) {
      setProblem('Enter your username first.')
      setNameMissing(true)
      nameField.current?.focus()
      return
    }
    if (!mayBeBig && size >= CONFIRM_FROM) {
      setProblem(null)
      setConfirming({ reason: 'size', sendNow: true })
      return
    }
    setStarting(true)
    setProblem(null)
    if (linked && account && account.id !== activeId) {
      try {
        const res = await fetch('/api/accounts/active', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: account.id }),
        })
        if (!res.ok) throw new Error(String(res.status))
      } catch {
        setStarting(false)
        setProblem('Couldn’t switch to that account. Try again.')
        return
      }
    }
    try {
      localStorage.setItem(
        'chessics_session',
        JSON.stringify(analyzeSession({ ...who, batchSize: size, timeControlFilter: filter, calibrationLevel, older }))
      )
    } catch {
      setStarting(false)
      setProblem('Allow browser storage to start your analysis.')
      return
    }
    if (!prefersReducedMotion()) await new Promise((r) => setTimeout(r, 260))
    router.push('/analyzing')
  }

  const which = (
    <div role="group" aria-label={noAccount ? 'Which games' : 'Which older games'} className="analyze-segments">
      <button type="button" aria-pressed={filter === 'rapid_blitz'} onClick={() => setFilter('rapid_blitz')}>
        Rapid and blitz
      </button>
      <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
        All games
      </button>
    </div>
  )

  return (
    <form className="analyze-form" onSubmit={start}>
      <div className="analyze-head">
        <h1 className="editorial-title">Analyze games</h1>
        {noAccount ? (
          <fieldset className="analyze-new-account">
            <legend className="sr-only">Account</legend>
            <div role="group" aria-label="Site" className="analyze-segments">
              {(['chess_com', 'lichess'] as const).map((p) => (
                <button key={p} type="button" aria-pressed={platform === p} onClick={() => setPlatform(p)}>
                  {PLATFORM_LABEL[p]}
                </button>
              ))}
            </div>
            <input
              {...CHESS_USERNAME_FIELD}
              aria-label={chessUsernameText(`${PLATFORM_LABEL[platform]} username`)}
              placeholder={chessUsernameText('Username')}
              maxLength={50}
              value={username}
              ref={nameField}
              aria-invalid={nameMissing || undefined}
              aria-describedby={problem ? 'analyze-problem' : undefined}
              onChange={(e) => {
                setUsername(e.target.value)
                if (nameMissing) setProblem(null)
                setNameMissing(false)
              }}
              className="analyze-input"
            />
          </fieldset>
        ) : accounts.length === 1 ? (
          <p className="analyze-account">{accountLabel(accounts[0])}</p>
        ) : (
          <OptionPicker
            label="Account"
            value={accountId}
            onChange={setAccountId}
            options={accounts.map((a) => ({ value: a.id, label: accountLabel(a) }))}
            className="analyze-picker"
          />
        )}
        {!noAccount && <p className="analyze-news" role="status">{news}</p>}
      </div>

      <div className="analyze-controls">
        {!noAccount && (
          <nav aria-label="Which games" className="analyze-segments">
            <Link href="/analyze" replace scroll={false} aria-current={older ? undefined : 'true'}>Newest games</Link>
            <Link href="/analyze?older=1" replace scroll={false} aria-current={older ? 'true' : undefined}>Older games</Link>
          </nav>
        )}
        <fieldset className="analyze-sizes" style={{ '--at': BATCH_CHOICES.indexOf(size) } as React.CSSProperties}>
          <legend>
            How many games
            {count !== undefined && count > 0 && <span>{count} {older ? 'waiting' : 'in your library'}</span>}
          </legend>
          <div>
            {BATCH_CHOICES.map((n) => (
              <label key={n}>
                <input type="radio" name="size" value={n} checked={size === n} onChange={() => { setSize(n); if (confirming && n < (confirming.reason === 'size' ? CONFIRM_FROM : size)) setConfirming(null) }} className="sr-only" />
                <span>{n}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {!noAccount && (
          <div className="analyze-batch">
            {count === 0 && (
              <div data-unsettled={unsettled}>
                <p className="analyze-dates">{older ? 'No older games waiting' : 'No games yet'}</p>
                <p>{older ? 'Every older game in your library is analyzed.' : 'Your library is empty.'}</p>
              </div>
            )}
            {batch.length > 0 && <p className="analyze-dates">{dateSpan(batch, timeZone)}</p>}
            {done > 0 && <p>{fresh > 0 ? `${fresh} new, ${done} already analyzed` : `${done === 1 ? 'It is' : `All ${done} are`} already analyzed`}</p>}
            {results.length > 0 && (
              <div className="analyze-tally" role="group" aria-label="Point out on the boards">
                {results.map((t) => (
                  <button
                    key={t.result}
                    type="button"
                    aria-pressed={held === t.result}
                    onClick={() => setHeld(held === t.result ? null : t.result)}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setPointed(t.result) }}
                    onPointerLeave={() => setPointed(null)}
                  >
                    {t.words}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {noAccount && which}

        {problem && (
          <p role="alert" id="analyze-problem" className="analyze-problem">
            {problem}
          </p>
        )}

        {confirming ? (
          <ConfirmEmail
            email={email}
            reason={confirming.reason}
            games={confirming.gameId ? 1 : size}
            sendNow={confirming.sendNow}
            smaller={SMALLER}
            onSmaller={() => { setSize(SMALLER); setConfirming(null) }}
            onConfirmed={() => void afterConfirming()}
          />
        ) : limit ? (
          <div role="alert" className="analyze-limit">
            <h2>{limit.title}</h2>
            <p>{limit.why}</p>
            <Link href="/reports" className="editorial-action">See your reports</Link>
            {errorCode === OWN_LIMIT_CODE && <p>Coach, or need more? Email <ContactLink /></p>}
          </div>
        ) : (<>
        <button type="submit" className="editorial-action" disabled={starting}>
          {starting ? 'Starting…' : `Analyze ${size} games`}
        </button>
        <p className="analyze-after">
          {!confirmed && size >= CONFIRM_FROM
            ? 'We’ll email you a code first, to confirm your address.'
            : size - done === 0
            ? 'Nothing new to check, so your report is quick.'
            : `You get one report. ${done > 0 ? 'Games already analyzed are reused.' : size === 100 ? 'It can take several minutes.' : 'More games make habits clearer.'}`}
        </p>
        {!noAccount && (
          <p className="analyze-after">
            {batch.length > 0 ? 'For one game, press its board or open ' : 'For one game, open '}
            <Link href="/games">your library</Link>.
          </p>
        )}
        {!noAccount && missing > 0 && (
          <div className="analyze-older" data-unsettled={unsettled}>
            <p>{count === undefined ? 'Older games' : `Up to ${countNoun(missing, 'older game')}`} will be fetched from {site}.</p>
            {which}
          </div>
        )}
        </>)}
      </div>

      <GameWall key={accountId} games={games} size={size} starting={starting} settled={settled} mark={mark} onAnalyze={analyzeOne} />

      {newest?.result && (
        <p className="analyze-caption">
          The largest board is {older ? 'the newest of these' : 'your newest game'}, {AGAINST[newest.result]} {newest.opponent ?? 'an unknown opponent'}
          {newest.playedAt && ` on ${dateSpan([newest], timeZone)}`}.
        </p>
      )}
    </form>
  )
}
