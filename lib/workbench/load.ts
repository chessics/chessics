import type { SupabaseClient } from '@supabase/supabase-js'
import type { BatchPatternGroup, BatchReport, Trajectory, UserPattern } from '@/lib/supabase/types'
import { loadBatchDiagnosis } from '@/lib/diagnosis/load'
import { one } from '@/lib/supabase/embed'
import { linkedAccountsEnabled, reportV2Enabled } from '@/lib/flags'
import { lossesIn, type ReportHeadline } from '@/lib/report/headline'
import { readHeadline } from '@/lib/report/read-headline'
import { rowsFor, startAnalyses, startScoredGames, type AnalysisRow, type ReportGame, type ScoredGame } from '@/lib/workbench/early-rows'
import { parseCachedRecount, readRecount, recountFingerprint, recountStore, saveRecount, type RecountStore } from '@/lib/diagnosis/recount-cache'
import { trajectoriesWithHistory } from '@/lib/workbench/trajectory'
import { accountScope, type AccountScope } from '@/lib/accounts/active'
import { batchReportsForAccount, listBatchReports, type AccountBatch } from '@/lib/accounts/batches'
import { accuracyForReport } from '@/lib/games/accuracy'
import { readGameAccuracies, verifiedDelta } from '@/lib/games/read-accuracy'
import { earlierReports, headlineReport, trendReports, type ReportRow } from '@/lib/workbench/report-choice'

export interface WorkbenchReport {
  scope: AccountScope | null
  latestBatch: BatchReport | null
  trajectories: Record<string, Trajectory>
  allBatches: Array<{ overall_accuracy: number | null; generated_at: string }>
  earlier: ReportRow[]
  results: Record<string, 'win' | 'loss' | 'draw' | null> | undefined
  recounted: BatchPatternGroup[] | undefined
  outOfNowhere: number | null
  chainGames: number | null
  suddenGameIds: string[] | null
  headline: ReportHeadline | null
  loadFailed: boolean
}

interface ReportOptions {
  scope?: AccountScope | null | Promise<AccountScope | null>
  store?: RecountStore | null
  verified?: PromiseLike<unknown>
  games?: PromiseLike<ReadonlyMap<string, ReportGame>>
  onLead?: (row: BatchReport) => void
}

type HomeReport = Pick<WorkbenchReport, 'scope' | 'recounted' | 'suddenGameIds' | 'headline' | 'loadFailed'> & {
  latestBatch: Pick<BatchReport, 'id' | 'pattern_groups'> | null
}

export function loadHomeReport(supabase: SupabaseClient, userId: string, options: ReportOptions): Promise<HomeReport> {
  return readReport(supabase, userId, options, 'home')
}

export function loadWorkbenchReport(supabase: SupabaseClient, userId: string, options: ReportOptions = {}) {
  return readReport(supabase, userId, options, 'reports')
}

async function readReport(
  supabase: SupabaseClient, userId: string, options: ReportOptions, page: 'home' | 'reports',
): Promise<WorkbenchReport> {
  const includeHistory = page === 'reports'
  let latestBatch: BatchReport | null = null
  let trajectories: Record<string, Trajectory> = {}
  let allBatches: Array<{ overall_accuracy: number | null; generated_at: string }> = []
  let earlier: ReportRow[] = []
  let results: Record<string, 'win' | 'loss' | 'draw' | null> | undefined
  let recounted: BatchPatternGroup[] | undefined
  let outOfNowhere: number | null = null
  let chainGames: number | null = null
  let suddenGameIds: string[] | null = null
  let headline: ReportHeadline | null = null
  const v2 = reportV2Enabled()
  let loadFailed = false

  const store = options.store !== undefined ? options.store : recountStore()
  const leadColumns = includeHistory ? '*' : 'id, game_ids, game_count, pattern_groups'
  const scoredGames = includeHistory ? startScoredGames(supabase, userId, linkedAccountsEnabled()) : null
  const early = {
    scored: scoredGames ?? Promise.resolve(new Map<string, ScoredGame>()),
    games: scoredGames ?? options.games ?? Promise.resolve(new Map<string, ReportGame>()),
    analyses: startAnalyses(supabase, userId),
    lead: Promise.resolve(
      supabase.from('batch_reports').select(leadColumns).eq('user_id', userId).gte('game_count', 2)
        .order('generated_at', { ascending: false }).limit(1).maybeSingle<BatchReport>(),
    ).catch(() => null),
  }
  if (options.onLead) void early.lead.then((held) => { if (held?.data) options.onLead!(held.data) })
  const recountGames = async (gameIds: string[]): Promise<{ data: ReportGame[] | null; error: unknown }> => {
    const held = rowsFor<ReportGame>(await early.games, gameIds)
    return held
      ? { data: held, error: null }
      : supabase.from('games').select('id, result, played_at, opponent_username, user_color, is_analyzed, game_analyses(id)').in('id', gameIds).returns<ReportGame[]>()
  }
  const recountAnalyses = async (gameIds: string[]): Promise<{ data: AnalysisRow[] | null; error: unknown }> => {
    const held = rowsFor(await early.analyses, gameIds)
    return held ? { data: held, error: null } : supabase.from('game_analyses').select('id, game_id').in('game_id', gameIds)
  }
  const recountReads = (gameIds: string[], batchId: string) => Promise.all([
    recountGames(gameIds),
    recountAnalyses(gameIds),
    readRecount(store, batchId),
  ])
  const leadRow = async (id: string): Promise<{ data: unknown; error: unknown }> => {
    const held = await early.lead
    return held?.data?.id === id
      ? { data: held.data, error: null }
      : supabase.from('batch_reports').select(leadColumns).eq('id', id).maybeSingle()
  }
  const accuracies = async (gameIds: string[]) => readGameAccuracies(supabase, gameIds, await early.scored)

  const startLead = (rows: AccountBatch[]) => {
    const lead = headlineReport(rows)
    const trend = includeHistory ? trendReports(rows) : []
    const leadIndex = includeHistory && lead ? rows.findIndex(r => r.id === lead.id) : -1
    const before = leadIndex >= 0 ? rows[leadIndex + 1] : undefined
    const listedIds = lead?.game_ids ?? []
    const scoreIdsFor = (gameIds: string[]) => includeHistory
      ? [...trend.flatMap(r => r.game_ids ?? []), ...gameIds, ...(before?.game_ids ?? [])]
      : []
    const reads = Promise.all([
      lead
        ? leadRow(lead.id)
        : Promise.resolve({ data: null, error: null }),
      accuracies(scoreIdsFor(listedIds)),
      lead && listedIds.length > 0 ? recountReads(listedIds, lead.id) : Promise.resolve(null),
    ])
    reads.catch(() => undefined)
    return { rows, lead, trend, before, listedIds, scoreIdsFor, reads }
  }

  const listRead = listBatchReports(supabase, userId)
  const guessRead = listRead.then(({ data }) => startLead(data))
  guessRead.catch(() => undefined)
  const patternsRead = Promise.resolve(includeHistory
    ? supabase.from('user_patterns').select('pattern_type, trajectory, batch_history').eq('user_id', userId)
    : null)
  patternsRead.catch(() => undefined)
  const scope = await (options.scope !== undefined
    ? options.scope
    : accountScope(supabase, userId).catch((err) => {
        console.error('[workbench] linked accounts:', err)
        return null
      }))
  const own = scope === null
    ? { data: [], error: null }
    : scope.scoped ? await batchReportsForAccount(supabase, userId, scope.active?.id ?? null, listRead, early.games) : await listRead
  const rows = own.data
  const listFailed = !!own.error
  const guess = await guessRead
  const { lead, trend, before, listedIds, scoreIdsFor, reads } =
    rows.length === guess.rows.length ? guess : startLead(rows)
  const [[batchResult, firstScores, firstRecount], patternsResult] = await Promise.all([
    reads,
    scope === null || (scope.scoped && scope.accounts.length > 1) ? null : patternsRead,
  ])

  loadFailed = scope === null || listFailed || !!batchResult.error
  latestBatch = (batchResult.data ?? null) as BatchReport | null
  if (includeHistory) earlier = earlierReports(rows, lead?.id ?? null)
  if (patternsResult) {
    trajectories = trajectoriesWithHistory(
      ((patternsResult as { data: unknown[] | null }).data ?? []) as Pick<UserPattern, 'pattern_type' | 'trajectory' | 'batch_history'>[]
    )
  }

  const ids = latestBatch?.game_ids ?? []
  const sameIds = ids.length === listedIds.length && ids.every((id, i) => id === listedIds[i])
  const [scores, recount] = sameIds
    ? [firstScores, firstRecount]
    : await Promise.all([
        accuracies(scoreIdsFor(ids)),
        latestBatch && ids.length > 0 ? recountReads(ids, latestBatch.id) : Promise.resolve(null),
      ])
  const previous = latestBatch?.accuracy_delta != null ? before : undefined
  allBatches = trend.map(r => ({ generated_at: r.generated_at, overall_accuracy: accuracyForReport(r, scores) }))
  if (includeHistory && latestBatch) {
    const accuracy = accuracyForReport(latestBatch, scores)
    const delta = previous ? verifiedDelta(accuracy, accuracyForReport(previous, scores),
      latestBatch.overall_accuracy, previous.overall_accuracy, latestBatch.accuracy_delta) : null
    latestBatch = { ...latestBatch, overall_accuracy: accuracy, accuracy_delta: delta }
  }

  if (latestBatch && ids.length > 0) {
    const [gamesRead, analysesRead, saved] = recount ?? (await recountReads(ids, latestBatch.id))
    const games = gamesRead.data ?? []
    if (!gamesRead.error && gamesRead.data) results = Object.fromEntries(games.map((g) => [g.id, g.result]))
    const diagnosisGames = games.flatMap((g) => (g.user_color ? [{ ...g, user_color: g.user_color }] : []))
    const analyses = analysesRead.data ?? []
    const pairs = (rows: Array<{ id: string | null | undefined; game_id: string }>) => rows.map((a) => `${a.game_id}:${a.id}`).sort().join(',')
    const rowsRead =
      !gamesRead.error && !!gamesRead.data && !analysesRead.error && !!analysesRead.data &&
      games.length === new Set(ids).size &&
      games.every((g) => g.is_analyzed === true && !!one(g.game_analyses)?.id) &&
      pairs(games.map((g) => ({ id: one(g.game_analyses)?.id, game_id: g.id }))) === pairs(analyses)
    const fingerprint = recountFingerprint({ groups: latestBatch.pattern_groups ?? [], gameIds: ids, games: diagnosisGames, analyses })
    const held = rowsRead ? parseCachedRecount(saved.value, fingerprint) : null
    const cached = held && v2 && held.headline === undefined ? null : held
    if (cached) {
      recounted = cached.groups
      outOfNowhere = cached.outOfNowhere.length
      chainGames = cached.chainGames
      suddenGameIds = cached.outOfNowhere
      headline = (v2 && cached.headline) || null
    } else {
      const diagnosis = await loadBatchDiagnosis(supabase, userId, latestBatch.pattern_groups ?? [], ids, diagnosisGames, analyses, options.verified)
      recounted = diagnosis.groups
      outOfNowhere = diagnosis.outOfNowhere?.length ?? null
      chainGames = diagnosis.chainGames
      suddenGameIds = diagnosis.outOfNowhere
      const named = v2 && diagnosis.blunders
        ? await readHeadline(supabase, diagnosis.blunders, latestBatch.game_count ?? ids.length, lossesIn(games), options.verified)
        : null
      headline = named?.headline ?? null
      if (rowsRead && !saved.failed && diagnosis.complete && diagnosis.outOfNowhere && named?.complete !== false) {
        await saveRecount(store, latestBatch.id, fingerprint, {
          groups: diagnosis.groups,
          chainGames: diagnosis.chainGames,
          outOfNowhere: diagnosis.outOfNowhere,
          ...(named ? { headline } : {}),
        })
      }
    }
  }

  return { scope, latestBatch, trajectories, allBatches, earlier, results, recounted, outOfNowhere, chainGames, suddenGameIds, headline, loadFailed }
}
