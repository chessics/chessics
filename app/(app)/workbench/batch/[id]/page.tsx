import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { accuracyForReport, withAccuracy } from '@/lib/games/accuracy'
import {
  readGameAccuracies, readGamesWithAccuracy, readNameFromGames, startReportHistory, verifiedDelta,
  type ReportGameRow,
} from '@/lib/games/read-accuracy'
import ReportView from '@/components/report/ReportView'
import { one } from '@/lib/supabase/embed'
import { createClient } from '@/lib/supabase/server'
import { earlyUser } from '@/lib/supabase/early-user'
import { lossesIn } from '@/lib/report/headline'
import { headlineGameIds, withoutStripResults } from '@/lib/report/game-strip'
import { loadBatchDiagnosis, reportBlundersOf, startDiagnosisReads } from '@/lib/diagnosis/load'
import { buildFindings } from '@/lib/diagnosis/finding'
import { reportFindings } from '@/lib/report/spine'
import { blunderReport } from '@/lib/report/blunder-report'
import { loadLeadMoves, loadLeadPgns } from '@/lib/report/lead-moves'
import { loadReasons } from '@/lib/report/load-reasons'
import { namedGroups } from '@/lib/report/named-groups'
import { chaptersEnabled, reportV2Enabled } from '@/lib/flags'
import { checkBatchProse } from '@/lib/prose/check'
import { openFinding } from '@/lib/workbench/finding-link'
import { boardKey } from '@/lib/auth/wanted'
import type { BatchPatternGroup, BatchReport, Profile } from '@/lib/supabase/types'

export const metadata: Metadata = { title: 'Batch report' }

interface BatchPageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ finding?: string | string[];  board?: string | string[] }>
}

export default async function BatchReportPage(props: BatchPageProps) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const supabase = await createClient()

  const { userId, verified, confirmed } = await earlyUser(supabase)
  if (!userId) notFound()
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
  const reasonsRead = leadsRead.then(async (leads) => leads ? (await loadReasons(leads, await leadMovesRead, verified)).reasons : undefined)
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
        reasons: await reasonsRead,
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

  return (
    <ReportView
      id={batch.id}
      gameCount={batch.game_count}
      generatedAt={batch.generated_at}
      verdict={verdict}
      tail={prose.tail}
      games={orderedGames.map((g) => ({ id: g.id, result: g.result, opponent: g.opponent_username, playedAt: g.played_at, accuracy: g.overall_accuracy, evaluated: g.evaluated, opening: g.opening_name, color: g.user_color }))}
      affected={affected}
      blunders={blunders}
      findings={findings}
      opened={[searchParams?.finding].flat()[0]}
      from={boardKey(searchParams?.board)}
      initialTag={openFinding(findings, searchParams?.finding)}
      rating={syncedRating}
      accuracy={accuracy}
      delta={delta}
      username={platformUsername}
      platform={platform}
      calibrationLevel={profile?.preferred_calibration_override ?? batch.calibration_level_used}
    />
  )
}
