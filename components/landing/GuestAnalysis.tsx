'use client'

import { useContext, useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { landingErrorMessage } from '@/lib/sync/poll'
import { DAILY_CAP_CODE, limitMessage, OWN_LIMIT_CODE } from '@/lib/ratelimit-message'
import { CONTACT_EMAIL } from '@/lib/site'
import { useLimitNotice } from '@/lib/use-limit-notice'
import { landingPlan } from '@/lib/sync/resume'
import { MANY_PATH, saveGuestSession, STORAGE_MESSAGE, type ChessicsSession, type Platform } from '@/lib/guest-session'
import { routeHref, SOLO_PATH } from '@/lib/review/solo/route'
import { GuestName } from './guest-name'
import styles from './landing.module.css'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'

type ResumeState = 'idle' | 'checking' | 'ready' | 'processing'

type Job = 'ten' | 'one'
const JOBS: Array<{ job: Job; title: string; what: string }> = [
  { job: 'ten', title: 'Last 10 games', what: 'Find repeated mistakes' },
  { job: 'one', title: 'One game', what: 'See where it turned' },
]

function ErrorNotice({ text, onClose }: { text: string; onClose: () => void }) {
  const end = text.indexOf('. ')
  return (
    <div role="alert" className={styles.alert}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6.5v7M12 16v2" />
      </svg>
      <p>
        <strong>{end < 0 ? text : text.slice(0, end + 1)}</strong>
        {end >= 0 && <> <span>{text.slice(end + 2)}</span></>}
      </p>
      <button type="button" onClick={onClose} aria-label="Close" className={styles.alertClose}>
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
          <path d="M2.5 2.5l11 11M13.5 2.5l-11 11" />
        </svg>
      </button>
    </div>
  )
}

export default function GuestAnalysis({ tenOnly = false, oneOnly = false, here = false }: { tenOnly?: boolean; oneOnly?: boolean; here?: boolean }) {
  const [username, setUsername] = useState('')
  const [platform, setPlatform] = useState<Platform>('chess.com')
  const [job, setJob] = useState<Job>(oneOnly ? 'one' : 'ten')
  const [resumeState, setResumeState] = useState<ResumeState>('checking')
  const [resumeSession, setResumeSession] = useState<ChessicsSession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [empty, setEmpty] = useState(false)
  const [refused, setRefused] = useState<{ code: string; retryAt: string | null } | null>(null)
  const limit = useLimitNotice(refused?.code ?? null, refused?.retryAt ?? null)
  const router = useRouter()
  const known = useContext(GuestName)
  useEffect(() => { if (known) { setUsername(known.name); setPlatform(known.platform) } }, [known])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('error')
    if (code && limitMessage(code, 0)) setRefused({ code, retryAt: params.get('retryAt') })
    else setError(landingErrorMessage(code))

    async function checkResume() {
      let raw: string | null
      try { raw = localStorage.getItem('chessics_session') } catch { setResumeState('idle'); return }
      if (!raw) {
        setResumeState('idle')
        return
      }

      let session: ChessicsSession
      try {
        session = JSON.parse(raw) as ChessicsSession
      } catch {
        try { localStorage.removeItem('chessics_session') } catch {  }
        setResumeState('idle')
        return
      }

      if (code && typeof session?.username === 'string') {
        setUsername(session.username)
        if (session.platform === 'lichess' || session.platform === 'chess.com') setPlatform(session.platform)
      }

      const plan = await landingPlan(session, (url) => fetch(url))
      if (plan === 'ready') {
        setResumeSession(session)
        setResumeState('ready')
      } else if (plan === 'processing') {
        router.replace('/analyzing')
      } else {
        setResumeState('idle')
      }
    }

    checkResume()
  }, [router])

  const handleUsernameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setUsername(val)
    setEmpty(false)
    if (val.includes('.')) setPlatform('chess.com')
  }

  const inputRef = useRef<HTMLInputElement>(null)
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim()) { setEmpty(true); inputRef.current?.focus(); return }
    if (job === 'one') {
      router.push(routeHref({ at: 'games', site: platform === 'lichess' ? 'lichess' : 'chess_com', name: username.trim() }))
      return
    }
    if (!saveGuestSession(username, platform, here ? MANY_PATH : undefined)) {
      setError(STORAGE_MESSAGE)
      return
    }
    router.push('/analyzing')
  }

  const closeError = () => {
    setError(null)
    const url = new URL(window.location.href)
    url.searchParams.delete('error')
    window.history.replaceState(null, '', url)
    inputRef.current?.focus({ preventScroll: true })
  }

  const handleStartFresh = () => {
    try { localStorage.removeItem('chessics_session') } catch {  }
    setResumeState('idle')
    setResumeSession(null)
  }

  const showForm = resumeState === 'idle' || resumeState === 'checking'
  const platformName = platform === 'chess.com' ? 'Chess.com' : 'Lichess'

  return (
    <div className={styles.access}>
        {error && <ErrorNotice text={error} onClose={closeError} />}

        {resumeState === 'ready' && resumeSession && (
          <div className={styles.resume}>
            <div className={styles.resumeText}>
              <p className={styles.resumeTitle}>Your analysis is ready</p>
              <p className={styles.resumeMeta}>
                {resumeSession.username} · {resumeSession.platform === 'chess.com' ? 'Chess.com' : 'Lichess'} · {resumeSession.batchSize ?? 25} games
              </p>
            </div>
            <div className={styles.resumeActions}>
              <a href="/report" className={styles.primary}>View your report</a>
              <a href="/signup" className={styles.secondary}>Sign up to save &amp; view results →</a>
              <a href="/login" className={styles.secondary}>Sign in to existing account</a>
            </div>
            <button type="button" onClick={handleStartFresh} className={styles.textButton}>
              Discard and start a new analysis
            </button>
          </div>
        )}

        {showForm && limit && (
          <div role="alert" className={styles.limit}>
            <h2>{limit.title}</h2>
            <p>{limit.why}</p>
            <div className={styles.resumeActions}>
              {refused?.code === DAILY_CAP_CODE ? (
                <>
                  <a href={SOLO_PATH} className={styles.primary}>Review one game</a>
                  <a href="/example" className={styles.secondary}>See an example report</a>
                </>
              ) : (
                <>
                  <a href="/signup" className={styles.primary}>Sign up free</a>
                  <a href="/login" className={styles.secondary}>Sign in</a>
                  <a href={SOLO_PATH} className={styles.secondary}>Review one game</a>
                </>
              )}
            </div>
            {refused?.code === OWN_LIMIT_CODE && (
              <p className={styles.limitContact}>Coach, or need more? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
            )}
          </div>
        )}

        {showForm && !limit && (
          <form onSubmit={handleSubmit} className={styles.form}>
            {!tenOnly && !oneOnly && (
              <div className={styles.jobs} role="group" aria-label="What to analyze">
                {JOBS.map((j) => (
                  <button key={j.job} type="button" onClick={() => setJob(j.job)} aria-pressed={job === j.job} className={styles.job}>
                    <span>{j.title}</span> <span>{j.what}</span>
                  </button>
                ))}
              </div>
            )}
            <div className={styles.fields}>
              <div className={styles.platformPicker} role="group" aria-label="Platform">
                {(['chess.com', 'lichess'] as Platform[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlatform(p)}
                    aria-pressed={platform === p}
                    className={styles.platformButton}
                  >
                    {p === 'chess.com' ? 'Chess.com' : 'Lichess'}
                  </button>
                ))}
              </div>

              <input
                ref={inputRef}
                {...CHESS_USERNAME_FIELD}
                placeholder={chessUsernameText(`Your ${platformName} username`)}
                value={username}
                onChange={handleUsernameChange}
                aria-label={chessUsernameText(`${platformName} username`)}
                className={styles.username}
              />

              <button type="submit" className={styles.analyzeButton}>
                {job === 'one' ? 'Choose a game' : 'Analyze 10 games'} <span aria-hidden="true">→</span>
              </button>
            </div>
            <p className={styles.note}>
              <span aria-live="polite" data-empty={empty || undefined}>{empty ? chessUsernameText('Type a username first.') : 'Free. No signup needed.'}</span>
              {job === 'one' ? <a href={routeHref({ at: 'paste' })}>Paste a game instead</a> : <a href={here ? '#report' : '/example'}>See an example report</a>}
            </p>
          </form>
        )}

    </div>
  )
}
