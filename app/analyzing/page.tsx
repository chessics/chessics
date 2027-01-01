'use client'

import { failedHref } from '@/lib/guest-session'
import { notedSource } from '@/lib/analytics/source'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import AnalyzingView, { type StageStatus } from '@/components/analyzing/AnalyzingView'
import { useProgressFavicon } from '@/components/layout/progress-favicon'
import { POLL_INTERVAL_MS, createStatusPoller, pacedTick, syncErrorHref } from '@/lib/sync/poll'
import { planOnLoad } from '@/lib/sync/resume'
import { gamesForCount } from '@/lib/sync/batch-games'
import { useBatchGames } from '@/components/analyzing/use-batch-games'
import { FLAGS } from '@/lib/flags'
import { findReport, finishPlan, reportHref } from '@/lib/sync/finish'
import { tellAnalysisDone } from '@/lib/settings/notify'
import { createAnalysisWait, INITIAL_ESTIMATE, nextGamesProgress, type AnalysisWait, type GamesProgress } from '@/lib/sync/progress'

interface ChessicsSession {
  username: string
  platform: 'chess.com' | 'lichess'
  batchSize?: number
  calibrationLevel?: number
  timeControlFilter?: 'rapid_blitz' | 'all'
  sessionToken?: string
  jobId?: string
  older?: boolean
  reused?: number
  authed?: boolean
}

function platformApiValue(platform: string): 'chess_com' | 'lichess' {
  return platform === 'chess.com' ? 'chess_com' : 'lichess'
}

export default function AnalyzingPage() {
  const router = useRouter()
  const [session, setSession] = useState<ChessicsSession | null>(null)
  const [stages, setStages] = useState<StageStatus[]>(['active', 'pending', 'pending', 'pending'])
  const [progress, setProgress] = useState<GamesProgress>({ done: 0, total: null })
  const [wait, setWait] = useState<AnalysisWait | null>(null)
  const [readyHref, setReadyHref] = useState<string | null>(null)
  const [alreadyRunning, setAlreadyRunning] = useState(false)
  const [reused, setReused] = useState(0)
  const touchedRef = useRef(false)
  const [jobId, setJobId] = useState<string | null>(null)
  const games = gamesForCount(useBatchGames(jobId), progress.total)
  useProgressFavicon(stages)

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const clearAll = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (pollRef.current) clearInterval(pollRef.current)
  }, [])

  const leftRef = useRef(false)
  useEffect(() => {
    leftRef.current = false
    return () => {
      leftRef.current = true
    }
  }, [])

  const finish = useCallback(
    async (authed: boolean, jobId: string) => {
      setStages(['complete', 'complete', 'complete', 'complete'])
      const reportId = authed ? await findReport(jobId, fetch) : null
      if (leftRef.current) return
      const plan = finishPlan(authed, touchedRef.current, reportId)
      tellAnalysisDone({ title: 'Your report is ready', body: 'Your games have been read.', href: plan.href })
      if (plan.kind === 'wait') {
        setReadyHref(plan.href)
        return
      }
      timerRef.current = setTimeout(() => {
        router.push(plan.href)
      }, plan.afterMs)
    },
    [router]
  )

  const startPolling = useCallback(
    (jobId: string, authed: boolean) => {
      setJobId(jobId)
      const readWait = createAnalysisWait()
      const tick = createStatusPoller<{
        status: 'queued' | 'processing' | 'complete' | 'failed'
        progress: number
        gameCount: number
        stage: 1 | 2 | 3 | 4
        stageDetail: string | null
        updatedAt?: string | null
      }>({
        fetchStatus: () => fetch(`/api/sync/status?jobId=${jobId}`),
        onGiveUp: (reason) => {
          clearInterval(pollRef.current!)
          router.push(failedHref(`/?error=${reason}`))
        },
        onStatus: (data) => {
          const stageIndex = (data.stage ?? 1) - 1
          const newStages: StageStatus[] = ['pending', 'pending', 'pending', 'pending']
          for (let i = 0; i < stageIndex; i++) newStages[i] = 'complete'
          if (data.status === 'queued') newStages[0] = 'complete'
          else newStages[stageIndex] = 'active'
          setStages(newStages)
          setWait(readWait(data))

          setProgress((prev) => nextGamesProgress(prev, data, batchSizeRef.current))

          if (data.status === 'complete') {
            clearInterval(pollRef.current!)
            void finish(authed, jobId)
            return 'stop'
          }
          if (data.status === 'failed') {
            clearInterval(pollRef.current!)
            router.push(failedHref('/?error=analysis_failed'))
            return 'stop'
          }
        },
      })

      pollRef.current = setInterval(pacedTick(tick), POLL_INTERVAL_MS)
    },
    [router, finish]
  )

  const batchSizeRef = useRef(10)

  useEffect(() => {
    const raw = localStorage.getItem('chessics_session')
    if (!raw) {
      router.replace('/')
      return
    }
    try {
      setSession(JSON.parse(raw) as ChessicsSession)
    } catch {
      router.replace('/')
    }
  }, [router])

  useEffect(() => {
    if (!session) return
    const batchSize = session.batchSize ?? 10
    batchSizeRef.current = batchSize
    let cancelled = false

    async function startSync() {
      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: session!.username,
            platform: platformApiValue(session!.platform),
            batchSize,
            calibrationLevel: session!.calibrationLevel,
            timeControlFilter: session!.timeControlFilter ?? 'rapid_blitz',
            sessionToken: session!.sessionToken,
            older: session!.older,
            source: notedSource(),
          }),
        })

        if (cancelled) return
        if (!res.ok) {
          const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
          if (!cancelled) router.push(failedHref(syncErrorHref(errData.error ?? 'sync_failed', res.headers.get('Retry-After'))))
          return
        }

        const data = (await res.json()) as { jobId: string; authed?: boolean; foreign?: boolean; alreadyRunning?: boolean; reused?: number; reportId?: string }
        if (cancelled) return
        if (data.reportId) return router.replace(reportHref(true, data.reportId))
        const authed = data.authed ?? !session!.sessionToken
        setAlreadyRunning(authed && data.alreadyRunning === true)
        setReused(data.reused ?? 0)

        const raw = localStorage.getItem('chessics_session')
        if (raw) {
          try {
            const stored = JSON.parse(raw) as ChessicsSession
            localStorage.setItem('chessics_session', JSON.stringify({ ...stored, jobId: data.jobId, authed, reused: data.reused, ...(data.foreign ? { foreign: true } : {}) }))
          } catch {  }
        }

        setStages(['complete', 'pending', 'pending', 'pending'])
        setWait({ message: 'Waiting for analysis to start.', estimate: INITIAL_ESTIMATE })
        startPolling(data.jobId, authed)
      } catch {
        if (!cancelled) router.push(failedHref('/?error=network_error'))
      }
    }

    async function begin() {
      const plan = await planOnLoad(session!.jobId, (id) =>
        fetch(`/api/sync/status?jobId=${encodeURIComponent(id)}`)
      )
      if (cancelled) return
      const authed = session!.authed ?? !session!.sessionToken
      if (plan.kind === 'resume') {
        setReused(session!.reused ?? 0)
        setStages(['complete', 'pending', 'pending', 'pending'])
        setWait({ message: 'Checking the progress of your analysis.', estimate: INITIAL_ESTIMATE })
        startPolling(plan.jobId, authed)
      } else if (plan.kind === 'finished') {
        void finish(authed, plan.jobId)
      } else {
        startSync()
      }
    }

    begin()
    return () => {
      cancelled = true
      clearAll()
    }
  }, [session, startPolling, clearAll, router, finish])

  if (!session) return null

  return (
    <AnalyzingView
      platform={session.platform}
      batchSize={progress.total ?? games?.length ?? session.batchSize ?? 10}
      games={games}
      gamesDone={progress.done}
      stages={stages}
      wait={wait}
      readyHref={readyHref}
      puzzles={FLAGS.waitingPuzzles}
      alreadyRunning={alreadyRunning}
      reused={reused}
      onTouched={() => {
        touchedRef.current = true
      }}
    />
  )
}
