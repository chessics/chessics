'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { landingErrorMessage } from '@/lib/sync/poll'
import { DAILY_CAP_CODE, limitMessage, OWN_LIMIT_CODE } from '@/lib/ratelimit-message'
import { CONTACT_EMAIL } from '@/lib/site'
import { useLimitNotice } from '@/lib/use-limit-notice'
import { landingPlan } from '@/lib/sync/resume'
import { uuid } from '@/lib/uuid'
import styles from './landing.module.css'
import { CHESS_USERNAME_FIELD, chessUsernameText } from '@/lib/forms/chess-username-field'

export type Platform = 'chess.com' | 'lichess'

interface ChessicsSession {
  username: string
  platform: Platform
  batchSize?: number
  calibrationLevel?: number
  timeControlFilter?: 'rapid_blitz' | 'all'
  sessionToken?: string
  jobId?: string
  authed?: boolean
}

type ResumeState = 'idle' | 'checking' | 'ready' | 'processing'

export const STORAGE_MESSAGE = 'Allow browser storage to start your analysis.'

export function saveGuestSession(username: string, platform: Platform): boolean {
  let savedFilter: ChessicsSession['timeControlFilter']
  try {
    const prev = localStorage.getItem('chessics_session')
    if (prev) savedFilter = (JSON.parse(prev) as ChessicsSession).timeControlFilter
  } catch {  }
  const session: ChessicsSession = {
    username: username.trim(),
    platform,
    batchSize: 10,
    timeControlFilter: savedFilter ?? 'rapid_blitz',
    sessionToken: uuid(),
  }
  try {
    localStorage.setItem('chessics_session', JSON.stringify(session))
  } catch {
    return false
  }
  return true
}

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

export default function GuestAnalysis() {
  const [username, setUsername] = useState('')
  const [platform, setPlatform] = useState<Platform>('chess.com')
  const [resumeState, setResumeState] = useState<ResumeState>('checking')
  const [resumeSession, setResumeSession] = useState<ChessicsSession | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refused, setRefused] = useState<{ code: string; retryAt: string | null } | null>(null)
  const limit = useLimitNotice(refused?.code ?? null, refused?.retryAt ?? null)
  const router = useRouter()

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
    if (val.includes('.')) setPlatform('chess.com')
  }

  const inputRef = useRef<HTMLInputElement>(null)
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim()) { inputRef.current?.focus(); return }
    if (!saveGuestSession(username, platform)) {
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
                <a href="/example" className={styles.primary}>See an example report</a>
              ) : (
                <>
                  <a href="/signup" className={styles.primary}>Sign up free</a>
                  <a href="/login" className={styles.secondary}>Sign in</a>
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
                Analyze 10 games <span aria-hidden="true">→</span>
              </button>
            </div>
            <p className={styles.note}>
              <span>Your last 10 games, analyzed for free. No signup needed.</span>
              <a href="/example">See an example report</a>
              <span className={styles.accountLinks}><a href="/signup">Create an account</a> or <a href="/login">sign in</a></span>
            </p>
          </form>
        )}

    </div>
  )
}
