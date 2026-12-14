import type { SupabaseClient } from '@supabase/supabase-js'
import type { BatchPatternGroup, BatchReport, Game, Trajectory, UserPattern } from '@/lib/supabase/types'
import { loadBatchDiagnosis } from '@/lib/diagnosis/load'
import { one, type OneOrMany } from '@/lib/supabase/embed'
import { parseCachedRecount, readRecount, recountFingerprint, recountStore, saveRecount, type RecountStore } from '@/lib/diagnosis/recount-cache'
import { trajectoriesWithHistory } from '@/lib/workbench/trajectory'
import { accountScope, type AccountScope } from '@/lib/accounts/active'
import { batchReportsForAccount } from '@/lib/accounts/batches'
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
  loadFailed: boolean
}

export async function loadWorkbenchReport(
  supabase: SupabaseClient,
  userId: string,
  options: {
    scope?: AccountScope | null
    store?: RecountStore | null
    verified?: PromiseLike<unknown>
  } = {}
): Promise<WorkbenchReport> {
  let latestBatch: BatchReport | null = null
  let trajectories: Record<string, Trajectory> = {}
  let allBatches: Array<{ overall_accuracy: number | null; generated_at: string }> = []
  let earlier: ReportRow[] = []
  let results: Record<string, 'win' | 'loss' | 'draw' | null> | undefined
  let recounted: BatchPatternGroup[] | undefined
  let outOfNowhere: number | null = null
  let chainGames: number | null = null
  let suddenGameIds: string[] | null = null
  let loadFailed = false

  const scope =
    options.scope !== undefined
      ? options.scope
      : await accountScope(supabase, userId).catch((err) => {
          console.error('[workbench] linked accounts:', err)
          return null
        })

  let rows: (ReportRow & { game_ids: string[] | null })[] = []
  let listFailed = false
  let patternsRead: Promise<{ data: unknown[] | null }> | null = null
  if (scope === null) {
    loadFailed = true
  } else if (scope.scoped) {
    const own = await batchReportsForAccount(supabase, userId, scope.active?.id ?? null)
    rows = own.data
    listFailed = !!own.error
    if (scope.accounts.length <= 1) {
      patternsRead = Promise.resolve(supabase.from('user_patterns').select('pattern_type, trajectory, batch_history').eq('user_id', userId))
    }
  } else {
    const patterns = Promise.resolve(supabase.from('user_patterns').select('pattern_type, trajectory, batch_history').eq('user_id', userId))
    const reportsResult = await supabase
      .from('batch_reports')
      .select('id, generated_at, overall_accuracy, game_count, game_ids')
      .eq('user_id', userId)
      .order('generated_at', { ascending: false })
    rows = (reportsResult.data ?? []) as typeof rows
    listFailed = !!reportsResult.error
    patternsRead = patterns
  }

  const lead = scope === null ? null : headlineReport(rows)
  const trend = trendReports(rows)
  const leadIndex = lead ? rows.findIndex(r => r.id === lead.id) : -1
  const before = leadIndex >= 0 ? rows[leadIndex + 1] : undefined
  const listedIds = lead?.game_ids ?? []
  const store = options.store !== undefined ? options.store : recountStore()
  const scoreIdsFor = (gameIds: string[]) => [...trend.flatMap(r => r.game_ids ?? []), ...gameIds, ...(before?.game_ids ?? [])]
  const recountReads = (gameIds: string[], batchId: string) => Promise.all([
    supabase.from('games').select('id, result, played_at, opponent_username, user_color, is_analyzed, game_analyses(id)').in('id', gameIds),
    supabase.from('game_analyses').select('id, game_id').in('game_id', gameIds),
    readRecount(store, batchId),
  ])

  const [batchResult, patternsResult, firstScores, firstRecount] = await Promise.all([
    lead
      ? supabase.from('batch_reports').select('*').eq('id', lead.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    patternsRead ?? Promise.resolve(null),
    readGameAccuracies(supabase, scoreIdsFor(listedIds)),
    lead && listedIds.length > 0 ? recountReads(listedIds, lead.id) : Promise.resolve(null),
  ])

  if (scope !== null) loadFailed = listFailed || !!batchResult.error
  latestBatch = (batchResult.data ?? null) as BatchReport | null
  earlier = earlierReports(rows, lead?.id ?? null)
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
        readGameAccuracies(supabase, scoreIdsFor(ids)),
        latestBatch && ids.length > 0 ? recountReads(ids, latestBatch.id) : Promise.resolve(null),
      ])
  const previous = latestBatch?.accuracy_delta != null ? before : undefined
  allBatches = trend.map(r => ({ generated_at: r.generated_at, overall_accuracy: accuracyForReport(r, scores) }))
  if (latestBatch) {
    const accuracy = accuracyForReport(latestBatch, scores)
    const delta = previous ? verifiedDelta(accuracy, accuracyForReport(previous, scores),
      latestBatch.overall_accuracy, previous.overall_accuracy, latestBatch.accuracy_delta) : null
    latestBatch = { ...latestBatch, overall_accuracy: accuracy, accuracy_delta: delta }
  }

  if (latestBatch && ids.length > 0) {
    const [gamesRead, analysesRead, saved] = recount ?? (await recountReads(ids, latestBatch.id))
    const games = (gamesRead.data ?? []) as Array<
      Pick<Game, 'id' | 'result' | 'played_at' | 'opponent_username' | 'user_color' | 'is_analyzed'> & { game_analyses?: OneOrMany<{ id: string }> }
    >
    if (!gamesRead.error && gamesRead.data) results = Object.fromEntries(games.map((g) => [g.id, g.result]))
    const diagnosisGames = games.flatMap((g) => (g.user_color ? [{ ...g, user_color: g.user_color }] : []))
    const analyses = (analysesRead.data ?? []) as Array<{ id: string; game_id: string }>
    const pairs = (rows: Array<{ id: string | null | undefined; game_id: string }>) => rows.map((a) => `${a.game_id}:${a.id}`).sort().join(',')
    const rowsRead =
      !gamesRead.error && !!gamesRead.data && !analysesRead.error && !!analysesRead.data &&
      games.length === new Set(ids).size &&
      games.every((g) => g.is_analyzed === true && !!one(g.game_analyses)?.id) &&
      pairs(games.map((g) => ({ id: one(g.game_analyses)?.id, game_id: g.id }))) === pairs(analyses)
    const fingerprint = recountFingerprint({ groups: latestBatch.pattern_groups ?? [], gameIds: ids, games: diagnosisGames, analyses })
    const cached = rowsRead ? parseCachedRecount(saved.value, fingerprint) : null
    if (cached) {
      recounted = cached.groups
      outOfNowhere = cached.outOfNowhere.length
      chainGames = cached.chainGames
      suddenGameIds = cached.outOfNowhere
    } else {
      const diagnosis = await loadBatchDiagnosis(supabase, userId, latestBatch.pattern_groups ?? [], ids, diagnosisGames, analyses, options.verified)
      recounted = diagnosis.groups
      outOfNowhere = diagnosis.outOfNowhere?.length ?? null
      chainGames = diagnosis.chainGames
      suddenGameIds = diagnosis.outOfNowhere
      if (rowsRead && !saved.failed && diagnosis.complete && diagnosis.outOfNowhere) {
        await saveRecount(store, latestBatch.id, fingerprint, {
          groups: diagnosis.groups,
          chainGames: diagnosis.chainGames,
          outOfNowhere: diagnosis.outOfNowhere,
        })
      }
    }
  }

  return { scope, latestBatch, trajectories, allBatches, earlier, results, recounted, outOfNowhere, chainGames, suddenGameIds, loadFailed }
}
