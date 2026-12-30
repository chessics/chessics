'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { loadClient } from '@/lib/supabase/lazy-client'
import { ANALYZE_MORE_ID } from '@/lib/diagnosis/verdict'
import { uuid } from '@/lib/uuid'
import { sentenceCase } from '@/lib/diagnosis/finding'
import NextReport from './NextReport'
import './batch-controls.css'

type TimeControlFilter = 'rapid_blitz' | 'all'

const FILTER_OPTIONS: Array<{ value: TimeControlFilter; label: string }> = [
  { value: 'rapid_blitz', label: 'Rapid & blitz only' },
  { value: 'all', label: 'All games' },
]

const COACHING_LEVELS = [
  'complete beginners',
  'casual players',
  'club players',
  'serious improvers',
  'advanced players',
]

interface BatchControlsProps {
  username: string | null
  platform: 'chess.com' | 'lichess' | null
  calibrationLevel: number
  isGuest: boolean
  gameCount?: number
}

export default function BatchControls({
  username,
  platform,
  calibrationLevel,
  isGuest,
  gameCount = 0,
}: BatchControlsProps) {
  const router = useRouter()
  const [level, setLevel] = useState(calibrationLevel)
  const [filter, setFilter] = useState<TimeControlFilter>('rapid_blitz')
  const [saveFailed, setSaveFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [starting, setStarting] = useState<number | null>(null)
  const [saved, setSaved] = useState<{ username: string; platform: 'chess.com' | 'lichess' } | null>(null)
  const who = username && platform ? { username, platform } : saved

  useEffect(() => {
    try {
      const raw = localStorage.getItem('chessics_session')
      if (raw && (JSON.parse(raw) as { timeControlFilter?: TimeControlFilter }).timeControlFilter === 'all') {
        setFilter('all')
      }
      const s = raw ? (JSON.parse(raw) as { username?: string; platform?: 'chess.com' | 'lichess' }) : null
      if (s?.username && s.platform) setSaved({ username: s.username, platform: s.platform })
    } catch {  }
  }, [])

  const changeFilter = (next: TimeControlFilter) => {
    setFilter(next)
    let session: Record<string, unknown> = {}
    try {
      const raw = localStorage.getItem('chessics_session')
      if (raw) session = JSON.parse(raw) as Record<string, unknown>
    } catch {  }
    session.timeControlFilter = next
    localStorage.setItem('chessics_session', JSON.stringify(session))
  }

  const startBatch = (batchSize: number) => {
    if (!who) return
    setStarting(batchSize)
    const raw = localStorage.getItem('chessics_session')
    let sessionToken: string | undefined
    try {
      sessionToken = raw ? (JSON.parse(raw) as { sessionToken?: string }).sessionToken : undefined
    } catch {  }
    localStorage.setItem(
      'chessics_session',
      JSON.stringify({
        username: who.username,
        platform: who.platform,
        batchSize,
        calibrationLevel: level,
        timeControlFilter: filter,
        ...(isGuest ? { sessionToken: sessionToken ?? uuid() } : {}),
      })
    )
    router.push('/analyzing')
  }

  const changeLevel = async (next: number) => {
    setLevel(next)
    if (isGuest) {
      const raw = localStorage.getItem('chessics_session')
      try {
        const session = raw ? JSON.parse(raw) : {}
        localStorage.setItem('chessics_session', JSON.stringify({ ...session, calibrationLevel: next }))
      } catch {  }
      return
    }
    setSaving(true)
    setSaveFailed(false)
    try {
      const supabase = await loadClient()
      if (!supabase) throw new Error('Client unavailable')
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Session unavailable')
      const { error } = await supabase
        .from('profiles')
        .update({ preferred_calibration_override: next })
        .eq('id', session.user.id)
      if (error) throw error
    } catch {
      setLevel(level)
      setSaveFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const busy = starting !== null || (!isGuest && !who)
  if (!isGuest) return (
    <NextReport
      id={ANALYZE_MORE_ID}
      current={gameCount}
      filter={filter}
      filters={FILTER_OPTIONS}
      onFilter={(v) => changeFilter(v as TimeControlFilter)}
      level={level}
      levels={COACHING_LEVELS}
      onLevel={changeLevel}
      saving={saving}
      saveFailed={saveFailed}
      starting={starting !== null}
      disabled={busy}
      onStart={startBatch}
    />
  )
  return (
    <section id={ANALYZE_MORE_ID} className="more" aria-labelledby="more-title">
      <div className="more-head">
        <h2 id="more-title">Sign up to analyze more games</h2>
        <div className="flex flex-wrap gap-2">
          {[25, 50, 100].map((n) => (
            <button key={n} type="button" className="more-go" onClick={() => (isGuest ? router.push('/signup') : startBatch(n))} disabled={busy}>
              {starting === n ? 'Starting…' : `Analyze ${n} more`}
            </button>
          ))}
        </div>
      </div>

      <div className="more-set" role="group" aria-label="Which games">
        <p>Which games</p>
        <div className="flex flex-wrap more-options">
          {FILTER_OPTIONS.map((opt) => (
            <button key={opt.value} type="button" aria-pressed={filter === opt.value} onClick={() => changeFilter(opt.value)}>{opt.label}</button>
          ))}
        </div>
        {filter === 'rapid_blitz' && <p className="more-note">Bullet and daily games are left out.</p>}
      </div>

      <div className="more-set" role="group" aria-label="Written for">
        <p>Written for</p>
        <div className="flex flex-wrap more-options">
          {COACHING_LEVELS.map((label, i) => (
            <button key={i} type="button" disabled={saving} aria-pressed={level === i} onClick={() => changeLevel(i)}>{sentenceCase(label)}</button>
          ))}
        </div>
        {saveFailed && <p role="alert" className="more-note">Couldn’t save. Please try again.</p>}
      </div>

      {isGuest && (
        <div className="more-keep">
          <p>Save this so you don&apos;t lose it across devices.</p>
          <a href="/signup" className="editorial-action">Sign up and keep your report</a>
        </div>
      )}
    </section>
  )
}
