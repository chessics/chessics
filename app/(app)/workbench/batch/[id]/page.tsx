import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { accuracyForReport, withAccuracy } from '@/lib/games/accuracy'
import {
  readGameAccuracies, readGamesWithAccuracy, readNameFromGames, startReportHistory, verifiedDelta,
  type ReportGameRow,
} from '@/lib/games/read-accuracy'
import { one } from '@/lib/supabase/embed'
import { createClient } from '@/lib/supabase/server'
import { earlyUser } from '@/lib/supabase/early-user'
import GameStrip from '@/components/report/GameStrip'
import BatchControls from '@/components/workbench/BatchControls'
import Diagnosis from '@/components/diagnosis/Diagnosis'
import SittingLine from '@/components/diagnosis/SittingLine'
import { PROSE_MEASURE, REPORT_COLUMN } from '@/components/report/column'
import { lossesIn } from '@/lib/report/headline'
import { headlineGameIds, withoutStripResults } from '@/lib/report/game-strip'
import { loadBatchDiagnosis, reportBlundersOf, startDiagnosisReads } from '@/lib/diagnosis/load'
import { buildFindings } from '@/lib/diagnosis/finding'
import { reportFindings } from '@/lib/report/spine'
import { blunderReport } from '@/lib/report/blunder-report'
import BlunderReport from '@/components/diagnosis/BlunderReport'
import { loadLeadMoves, loadLeadPgns } from '@/lib/report/lead-moves'
import { namedGroups } from '@/lib/report/named-groups'
import { chaptersEnabled, reportV2Enabled } from '@/lib/flags'
import { ANALYZE_MORE_ID, MORE_GAMES_HINT } from '@/lib/diagnosis/verdict'
import { checkBatchProse } from '@/lib/prose/check'
import { countNoun } from '@/lib/count-noun'
import { openFinding } from '@/lib/workbench/finding-link'
import { loadAccountSittings } from '@/lib/diagnosis/sittings-load'
import type { BatchPatternGroup, BatchReport, Profile } from '@/lib/supabase/types'

export const metadata: Metadata = { title: 'Batch report' }

interface BatchPageProps {
  params: { id: string }
  searchParams?: { finding?: string | string[] }
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function BatchReportPage({ params, searchParams }: BatchPageProps) {
  const supabase = await createClient()

  const { userId, verified, confirmed } = await earlyUser(supabase)
  if (!userId) notFound()
  const fatigueRead = loadAccountSittings(supabase, userId)
  fatigueRead.catch(() => undefined)
  const previousReport = startReportHistory(supabase, userId)

  const [batchResult, profileResult] = await Promise.all([
    supabase
      .from('batch_reports')
      .select('*')
      .eq('id', params.id)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase.from('profiles').select('current_rating, chess_com_username, lichess_username, preferred_calibration_override').eq('id', userId).maybeSingle(),
  ])

  const batch = batchResult.data as BatchReport | null
  if (!batch) notFound()
  const profile = (profileResult.data ?? null) as Profile | null

  const storedGroups = (batch.pattern_groups ?? []) as BatchPatternGroup[]

  const gameIds = Array.from(new Set(batch.game_ids ?? []))
  const diagnosisReads = startDiagnosisReads(supabase, userId, gameIds, verified)
  const gamesRead = readGamesWithAccuracy<ReportGameRow>(supabase, gameIds, 'report')
  gamesRead.catch(() => undefined)
  const previousRead = batch.accuracy_delta === null ? null : previousReport(
    batch.generated_at, gamesRead.then(rows => rows.find(row => row.id === gameIds[0])?.account_id ?? null))
  previousRead?.catch(() => undefined)
  const nameRead = profile?.chess_com_username || profile?.lichess_username ? null : readNameFromGames(supabase, gameIds)
  nameRead?.catch(() => undefined)
  if (!(await confirmed)) notFound()
  const gameRows = await gamesRead
  const gamesById = new Map(gameRows.map(row => [row.id, withAccuracy(row)]))
  const orderedGames = gameIds.flatMap(id => gamesById.get(id) ?? [])
  const accuracy = accuracyForReport(batch, gamesById)
  const readDelta = async () => {
    if (accuracy === null) return null
    const previous = await previousRead
    if (!previous) return null
    const priorScores = await readGameAccuracies(supabase, previous.game_ids ?? [])
    return verifiedDelta(accuracy, accuracyForReport(previous, priorScores),
      batch.overall_accuracy, previous.overall_accuracy, batch.accuracy_delta)
  }
  const analyses = gameRows.flatMap(row => {
    const analysis = one(row.game_analyses)
    return analysis?.id ? [{ id: analysis.id, game_id: row.id }] : []
  })

  const chainsRead = gameRows.every(row => { const a = one(row.game_analyses); return !a?.id || Array.isArray(a.causal_chains) })
  const chains = chainsRead
    ? gameRows.flatMap(row => {
        const a = one(row.game_analyses)
        return a?.id ? (a.causal_chains ?? []).map(c => ({ game_analysis_id: a.id as string, ...c })) : []
      })
    : undefined
  const diagnosisGames = orderedGames.flatMap((g) =>
    g.user_color
      ? [{ id: g.id, played_at: g.played_at, opponent_username: g.opponent_username, result: g.result, user_color: g.user_color }]
      : []
  )
  const v2 = reportV2Enabled()
  const leadsRead = v2
    ? diagnosisReads.blunders.then(({ data, error }) => (error ? null : reportBlundersOf(diagnosisGames, data).sudden))
    : Promise.resolve(null)
  const leadMovesRead = leadsRead.then((leads) => leads && loadLeadMoves(supabase, leads))
  const leadPgnsRead = leadsRead.then((leads) => (leads ? loadLeadPgns(supabase, leads) : new Map<string, string | null>()))

  const diagnosisRead = loadBatchDiagnosis(
    supabase,
    userId,
    storedGroups,
    gameIds,
    diagnosisGames,
    analyses,
    verified,
    { reads: diagnosisReads, chains }
  )
  const [diagnosis, delta] = await Promise.all([diagnosisRead, readDelta()])
  const { instances, outOfNowhere, chainGames, chainGameIds, suddenBlunders, blunders: counted } = diagnosis
  const groups = namedGroups(diagnosis.groups, v2)

  const syncedRating =
    orderedGames
      .filter((g) => g.user_rating_at_time !== null)
      .sort((a, b) => (b.played_at ?? '').localeCompare(a.played_at ?? ''))[0]
      ?.user_rating_at_time ?? profile?.current_rating ?? null

  const fromGames = await nameRead
  const platform: 'chess.com' | 'lichess' | null = profile?.chess_com_username
    ? 'chess.com'
    : profile?.lichess_username
      ? 'lichess'
      : (fromGames?.platform ?? null)
  const platformUsername = profile?.chess_com_username ?? profile?.lichess_username ?? fromGames?.username ?? null

  const storedVerdict = storedGroups.find((g) => g.recurring)?.insight ?? batch.claude_narrative?.split(/(?<=[.!?])\s+/)[0] ?? null
  const blunders = v2 && counted
    ? blunderReport({
        ...counted,
        gameCount: batch.game_count,
        losses: lossesIn(orderedGames),
        moves: await leadMovesRead,
        pgns: await leadPgnsRead,
        chapterLinks: chaptersEnabled(),
      })
    : null
  const prose = checkBatchProse({
    storedVerdict,
    narrative: batch.claude_narrative,
    generatedAt: batch.generated_at,
    gameCount: batch.game_count,
    storedGroups,
    recounted: groups,
    results: new Map(orderedGames.map((g) => [g.id, g.result])),
    outOfNowhere: outOfNowhere?.length ?? null,
    chainGames,
    suddenFirst: v2,
    headline: blunders?.headline,
  })
  const verdict = prose.verdict

  const fatigue = await fatigueRead
  const affected = headlineGameIds({
    suddenLeads: !!verdict?.suddenLeads,
    suddenGameIds: blunders?.headline.gameIds ?? suddenBlunders.map((i) => i.gameId),
    recounted: groups,
    chainGameIds,
  })
  const findings = blunders ? [] : withoutStripResults(
    reportFindings({
      verdict,
      findings: buildFindings(groups, instances, batch.game_count),
      sudden: suddenBlunders,
      gameCount: batch.game_count,
    }),
    affected
  )
  const stripGames = orderedGames.map((g) => ({ id: g.id, result: g.result, opponent: g.opponent_username, playedAt: g.played_at }))

  return (
    <div className={`flex flex-col gap-10 ${REPORT_COLUMN}`}>
      <div className="flex flex-col gap-3">
        <Link
          href="/workbench"
          className="text-sm transition-opacity hover:opacity-70 w-fit"
          style={{ color: 'var(--text-dim)' }}
        >
          ← Back to your report
        </Link>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          {countNoun(batch.game_count, 'game')} · {formatDate(batch.generated_at)}
        </p>
      </div>

      <div className="flex flex-col gap-6">
        <GameStrip
          reportId={batch.id}
          verdict={verdict?.text ?? null}
          fixedHeadlineCount={!!blunders}
          games={stripGames}
          headlineIds={Array.from(affected)}
          reviewLinks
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
        <BlunderReport report={blunders} reviewLinks initialSlice={[searchParams?.finding].flat()[0]} />
      ) : (
        <Diagnosis findings={findings} reviewLinks initialTag={openFinding(findings, searchParams?.finding)} />
      )}

      <SittingLine line={fatigue} reviewLinks />

      <div className="flex flex-col gap-3">
        <hr className="hairline" />
        <div className="flex items-center gap-8 flex-wrap py-2">
          <div>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Rating</p>
            <p className="text-lg font-mono" style={{ color: 'var(--text)' }}>
              {syncedRating ?? '—'}
            </p>
          </div>
          <div>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Accuracy</p>
            <p className="text-lg font-mono" style={{ color: 'var(--text)' }}>
              {accuracy !== null ? `${accuracy}%` : '—'}
            </p>
          </div>
          <div>
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>Vs previous batch</p>
            <p
              className="text-lg font-mono"
              style={{
                color:
                  delta === null
                    ? 'var(--text-dim)'
                    : delta >= 0
                      ? 'var(--good)'
                      : 'var(--oxblood)',
              }}
            >
              {delta === null
                ? '—'
                : `${delta >= 0 ? '+' : ''}${delta}%`}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <hr className="hairline" />
        <h2 id="games-in-batch" className="text-base font-medium py-3" style={{ color: 'var(--text)', scrollMarginTop: 24 }}>
          Games in this batch
        </h2>
        {orderedGames.map((game) => {
          const isAffected = affected.has(game.id)
          return (
            <Link
              key={game.id}
              href={`/games/${game.id}/review`}
              prefetch={false}
              className="flex items-center gap-4 py-2.5 transition-opacity hover:opacity-75"
              style={{ borderTop: '1px solid var(--border)', textDecoration: 'none' }}
            >
              <span
                style={{
                  width: 3,
                  alignSelf: 'stretch',
                  background: isAffected ? 'var(--brass)' : 'transparent',
                }}
              />
              <span className="text-sm flex-1 truncate" style={{ color: 'var(--text)' }}>
                {game.opponent_username || 'Unknown opponent'}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-dim)' }}>
                {game.played_at ? formatDate(game.played_at) : '—'}
              </span>
              <span
                className="text-sm capitalize"
                style={{
                  width: 44,
                  color:
                    game.result === 'win'
                      ? 'var(--good)'
                      : game.result === 'loss'
                        ? 'var(--oxblood)'
                        : 'var(--text-muted)',
                }}
              >
                {game.result ?? '—'}
              </span>
              <span
                className="text-xs font-mono text-right"
                style={{ width: 44, color: 'var(--text-muted)' }}
              >
                {game.overall_accuracy !== null ? `${game.overall_accuracy}%` : game.evaluated ? '—' : 'Not analyzed'}
              </span>
            </Link>
          )
        })}
        {orderedGames.length === 0 && (
          <p className="text-sm py-3" style={{ color: 'var(--text-dim)' }}>
            No game data available for this batch.
          </p>
        )}
      </div>

      <Link
        href="/train"
        className="text-sm px-5 py-2.5 w-fit font-medium transition-opacity hover:opacity-80"
        style={{ color: 'var(--bg)', background: 'var(--brass)' }}
      >
        Train these positions
      </Link>

      <BatchControls
        username={platformUsername}
        platform={platform}
        calibrationLevel={profile?.preferred_calibration_override ?? batch.calibration_level_used}
        isGuest={false}
      />
    </div>
  )
}
