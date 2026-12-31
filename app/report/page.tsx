'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import GameStrip from '@/components/report/GameStrip'
import BatchControls from '@/components/workbench/BatchControls'
import Diagnosis from '@/components/diagnosis/Diagnosis'
import SittingLine from '@/components/diagnosis/SittingLine'
import TurningMoveTimes from '@/components/report/TurningMoveTimes'
import { batchAccuracy } from '@/lib/games/accuracy'
import { guestGameRows, turningMoveTimes } from '@/lib/report/game-moments'
import GuestGameMoment from '@/components/report/GuestGameMoment'
import { PROSE_MEASURE, REPORT_COLUMN } from '@/components/report/column'
import { headlineGameIds, withoutStripResults } from '@/lib/report/game-strip'
import { canonicalGuestResult, guestFatigue, guestBlunders, guestInstances, guestLeadMoves, guestReasons } from '@/lib/diagnosis/guest'
import { namedGroups } from '@/lib/report/named-groups'
import { buildFindings } from '@/lib/diagnosis/finding'
import { firstPerGame } from '@/lib/diagnosis/out-of-nowhere'
import { lossesIn } from '@/lib/report/headline'
import { reportFindings } from '@/lib/report/spine'
import { blunderReport } from '@/lib/report/blunder-report'
import BlunderReport from '@/components/diagnosis/BlunderReport'
import { ANALYZE_MORE_ID, MORE_GAMES_HINT } from '@/lib/diagnosis/verdict'
import { checkBatchProse } from '@/lib/prose/check'
import { chainGameIds, recountGroups } from '@/lib/diagnosis/recount'
import { mergeEvidence, type StandAloneByTag } from '@/lib/diagnosis/instance'
import type { GuestReportResult } from '@/types/guest'
import { reportLoadState, type ReportLoadState } from '@/lib/report/load-state'
import { countNoun } from '@/lib/count-noun'
import FeedbackButton from '@/components/feedback/FeedbackButton'
import GuestReport from '@/components/report/guest/GuestReport'
import { GUEST_SESSION_KEY, transferableGuestToken, type GuestTransferSession } from '@/lib/auth/transfer'

export default function GuestReportPage() {
  const router = useRouter()
  const [result, setResult] = useState<GuestReportResult | null>(null)
  const [sessionMeta, setSessionMeta] = useState<{ username: string; platform: 'chess.com' | 'lichess' } | null>(null)
  const [state, setState] = useState<'loading' | ReportLoadState>('loading')
  const [canSaveReport, setCanSaveReport] = useState(false)

  useEffect(() => {
    const raw = localStorage.getItem(GUEST_SESSION_KEY)
    if (!raw) {
      router.replace('/')
      return
    }
    let token: string | undefined
    try {
      const session = JSON.parse(raw) as GuestTransferSession & { username?: string; platform?: 'chess.com' | 'lichess' }
      token = session.sessionToken
      setCanSaveReport(Boolean(transferableGuestToken(session)))
      if (session.username && session.platform) {
        setSessionMeta({ username: session.username, platform: session.platform })
      }
    } catch {  }
    if (!token) {
      router.replace('/')
      return
    }
    fetch(`/api/guest/result?sessionToken=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const next = reportLoadState(res.status)
        if (next !== 'ready') {
          setState(next)
          return
        }
        setResult(canonicalGuestResult((await res.json()) as GuestReportResult))
        setState('ready')
      })
      .catch(() => setState(reportLoadState(null)))
  }, [router])

  const counted = useMemo(() => (result ? guestBlunders(result) : null), [result])
  const sudden = useMemo(() => firstPerGame(counted?.sudden ?? []), [counted])

  const { groups, findings, chainGames, chainIds } = useMemo(() => {
    if (!result) return { groups: [], findings: [], chainGames: 0, chainIds: [] as string[] }
    const standAlone: StandAloneByTag = new Map()
    const notOnBoard: StandAloneByTag = new Map()
    const instances = guestInstances(result, standAlone, notOnBoard)
    const stored = result.pattern_groups ?? []
    const recounted = namedGroups(recountGroups(stored, instances, mergeEvidence(standAlone, notOnBoard)), result.reportV2 === true)
    const chains = chainGameIds(stored, instances, standAlone, notOnBoard)
    return {
      groups: recounted,
      findings: buildFindings(recounted, instances, result.batch_report.game_count),
      chainGames: chains.size,
      chainIds: Array.from(chains),
    }
  }, [result])
  const blunders = useMemo(
    () =>
      result?.reportV2 === true && counted
        ? blunderReport({
            ...counted,
            losses: lossesIn(result.games),
            gameCount: result.batch_report.game_count,
            moves: guestLeadMoves(result),
            pgns: new Map(result.games.map((g) => [g.analysis_data.gameId, g.pgn])),
            chapterLinks: result.reportV2ChapterLinks === true,
            reasons: guestReasons(result),
          })
        : null,
    [result, counted]
  )
  const fatigue = useMemo(() => (result ? guestFatigue(result) : null), [result])
  const rows = useMemo(() => result ? guestGameRows(result.games, result.batch_report.game_ids ?? []) : [], [result])
  const times = useMemo(() => turningMoveTimes(rows), [rows])

  if (state === 'loading') return null

  if (state === 'error') {
    return (
      <main className="min-h-screen flex items-center justify-center px-4" style={{ background: 'var(--bg)' }}>
        <div className="text-center flex flex-col gap-3">
          <p className="text-base" style={{ color: 'var(--text)' }}>{"The report didn't load. Try again in a moment."}</p>
          <a href="/report" className="text-sm" style={{ color: 'var(--brass)' }}>Try again →</a>
          <FeedbackButton
            title="Report a problem"
            ask="What were you doing when it happened?"
            about={() => ({ facts: ['The guest report did not load'] })}
            className="text-sm min-h-[44px]"
            style={{ color: 'var(--text)', textDecoration: 'underline', textUnderlineOffset: 3 }}
          >
            Report a problem
          </FeedbackButton>
        </div>
      </main>
    )
  }

  if (state === 'missing' || !result) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4" style={{ background: 'var(--bg)' }}>
        <div className="text-center flex flex-col gap-3">
          <p className="text-base" style={{ color: 'var(--text)' }}>This analysis has expired.</p>
          <a href="/" className="text-sm" style={{ color: 'var(--brass)' }}>Run a new one →</a>
        </div>
      </main>
    )
  }

  const accuracy = batchAccuracy(result.batch_report.overall_accuracy, rows)
  const gameIds = result.batch_report.game_ids ?? []
  const prose = checkBatchProse({
    storedVerdict: result.batch_report.verdict,
    narrative: result.batch_report.claude_narrative,
    generatedAt: null,
    gameCount: result.batch_report.game_count,
    storedGroups: result.pattern_groups ?? [],
    recounted: groups,
    results: new Map(result.games.map((g) => [g.analysis_data.gameId, g.result])),
    outOfNowhere: sudden.length,
    chainGames,
    suddenFirst: result.reportV2 === true,
    headline: blunders?.headline,
  })
  const verdict = prose.verdict
  const affected = headlineGameIds({
    suddenLeads: !!verdict?.suddenLeads,
    suddenGameIds: blunders?.headline.gameIds ?? sudden.map((i) => i.gameId),
    recounted: groups,
    chainGameIds: chainIds,
  })
  const shownFindings = blunders ? [] : withoutStripResults(
    reportFindings({ verdict, findings, sudden, gameCount: result.batch_report.game_count }),
    affected
  )
  const byGameId = new Map(result.games.map((g) => [g.analysis_data.gameId, g]))
  const stripGames = Array.from(new Set(gameIds)).flatMap((id) => {
    const g = byGameId.get(id)
    return g ? [{ id, result: g.result, opponent: g.opponent_username, playedAt: g.played_at ?? null }] : []
  })

  if (result.reportV2 === true) {
    return (
      <GuestReport
        id={result.sessionToken}
        headline={verdict?.text ?? null}
        line={verdict?.line ?? null}
        tail={prose.tail}
        games={rows.map(({ game: g, evaluated, overall_accuracy }) => ({ id: g.analysis_data.gameId, result: g.result, opponent: g.opponent_username, playedAt: g.played_at ?? null, accuracy: overall_accuracy, evaluated, opening: g.opening_name, color: g.user_color }))}
        affected={Array.from(affected)}
        blunders={blunders}
        accuracy={accuracy}
        signedIn={!canSaveReport}
      >
        {(shownFindings.length > 0 || !verdict?.needsMoreGames) && <Diagnosis findings={shownFindings} reviewLinks={false} />}
      </GuestReport>
    )
  }

  return (
    <main className="min-h-screen px-4 sm:px-8 lg:px-12 py-12" style={{ background: 'var(--bg)' }}>
      <div className={`flex flex-col gap-10 ${REPORT_COLUMN}`}>
        <div className="flex items-baseline justify-between gap-4">
          <a href="/" className="font-logo" style={{ fontSize: 22, color: 'var(--text)', textDecoration: 'none' }}>
            chess<span style={{ color: 'var(--brass)' }}>ics</span>
          </a>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {countNoun(rows.filter(r => r.evaluated).length, 'game')} analyzed
          </p>
        </div>

        <div className="flex flex-col gap-6">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Guest reports are kept for 7 days.
            {canSaveReport && (
              <>
                {' '}
                <Link href="/signup" style={{ color: 'var(--brass)', textDecoration: 'underline' }}>
                  Sign up to keep this report
                </Link>.
              </>
            )}
          </p>
          <GameStrip
            reportId={`guest:${result.sessionToken}`}
            verdict={verdict?.text ?? null}
            fixedHeadlineCount={!!blunders}
            games={stripGames}
            headlineIds={Array.from(affected)}
            reviewLinks={false}
            restTarget="games-in-batch"
          >
          {verdict?.line && <p className="text-lg" style={{ color: 'var(--text-muted)' }} data-headline-line>{verdict.line}</p>}
          {verdict?.needsMoreGames && (
            <a
              href={`#${ANALYZE_MORE_ID}`}
              className="text-base w-fit transition-opacity hover:opacity-80"
              style={{ color: 'var(--brass)', textDecoration: 'underline', textUnderlineOffset: 3 }}
            >
              {MORE_GAMES_HINT} ↓
            </a>
          )}
          </GameStrip>
          {prose.tail && (
            <p className="text-base" style={{ color: 'var(--text-muted)', lineHeight: 1.7, maxWidth: PROSE_MEASURE }}>
              {prose.tail}
            </p>
          )}
        </div>

        {blunders ? (
          <BlunderReport report={blunders} reviewLinks={false} sourcesNote="Sign up to open full game reviews." />
        ) : (
          <Diagnosis
            findings={shownFindings}
            reviewLinks={false}
            sourcesNote="Sign up to open full game reviews with every chain."
          />
        )}

        <SittingLine line={fatigue} reviewLinks={false} />

        <div className="flex flex-col gap-3">
          <hr className="hairline" />
          <div className="flex items-center gap-8 py-2">
            <div>
              <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Accuracy</p>
              <p className="text-lg font-mono" style={{ color: 'var(--text)' }}>
                {accuracy === null ? '—' : `${accuracy}%`}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <hr className="hairline" />
          <h2 id="games-in-batch" className="text-base font-medium py-3" style={{ color: 'var(--text)', scrollMarginTop: 24 }}>Games in this batch</h2>
          <TurningMoveTimes times={times} />
          {rows.map(({ game, preview, evaluated, overall_accuracy }) => {
            const id = game.analysis_data.gameId
            const isAffected = affected.has(id)
            return (
              <div key={id} className="flex gap-4 py-2.5" style={{ borderTop: '1px solid var(--border)' }}>
                <span style={{ width: 3, alignSelf: 'stretch', background: isAffected ? 'var(--brass)' : 'transparent' }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-4">
                    <span className="text-sm flex-1 truncate" style={{ color: 'var(--text)' }}>
                      {game.opponent_username || 'Unknown opponent'}
                    </span>
                    <span
                      className="text-sm capitalize"
                      style={{
                        width: 44,
                        color: game.result === 'win' ? 'var(--good)' : game.result === 'loss' ? 'var(--oxblood)' : 'var(--text-muted)',
                      }}
                    >
                      {game.result}
                    </span>
                    <span className="text-xs font-mono text-right" style={{ width: 44, color: 'var(--text-muted)' }}>
                      {overall_accuracy === null ? (evaluated ? '—' : 'Not analyzed') : `${overall_accuracy}%`}
                    </span>
                  </div>
                  <GuestGameMoment game={game} preview={preview} />
                </div>
              </div>
            )
          })}
        </div>

        <BatchControls
          username={sessionMeta?.username ?? null}
          platform={sessionMeta?.platform ?? null}
          calibrationLevel={result.calibration_level}
          isGuest
        />
      </div>
    </main>
  )
}
