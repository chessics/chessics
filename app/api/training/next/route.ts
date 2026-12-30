import { ownedPositions } from '@/lib/training/positions-db'
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { earlyUser } from '@/lib/supabase/early-user'
import { one, type OneOrMany } from '@/lib/supabase/embed'
import { createServiceClient } from '@/lib/supabase/service'
import { allRows } from '@/lib/supabase/row-cap'
import { NO_STORE_HEADERS } from '@/lib/training/position-payload'
import { previousMove } from '@/lib/training/previous-move'
import { inReport, reportParam } from '@/lib/training/report-scope'
import { sessionSummary, type SummaryGame } from '@/lib/training/summary'
import { linkedAccountsEnabled, reasonGateEnabled, standaloneBlunderPositionsEnabled, trainingHumanOrderEnabled, trainingPoolsEnabled } from '@/lib/flags'
import { ROOT_SCORE_MOVE_SELECT, readPositions, rootScoreLookups, rootScores, type RootMoveScoreRow } from '@/lib/training/human-order'
import { gamesByPliesQueries } from '@/lib/supabase/row-cap'
import { accountScope, scopeAccountId } from '@/lib/accounts/active'
import { onAccount } from '@/lib/accounts/rules'
import {
  clampStartedAt,
  newItemPools,
  fromQueueSelectRow,
  nextStepBody,
  preTerminalLookups,
  preTerminalQueries,
  SESSION_UUID,
  withPreTerminalEvals,
  type MoveEvalRow,
  type NextStepRow,
  TRAINING_QUEUE_COLUMNS,
  TRAINING_QUEUE_GAME_COLUMNS,
  type QueueSelectRow,
} from '@/lib/training/next-step'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type QueueRow = QueueSelectRow & { games: OneOrMany<{ account_id?: string | null }> }

interface InteractionRow {
  position_id: string
  session_id: string
  chosen_move: string | null
  correct: boolean | null
  presentation_index: number
  created_at: string
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS })
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient()

  const { userId, verified, confirmed } = await earlyUser(supabase)
  if (!userId) return json({ error: 'Unauthorized' }, 401)

  const url = new URL(request.url)
  const sessionId = url.searchParams.get('session_id') ?? ''
  if (!SESSION_UUID.test(sessionId)) {
    return (await confirmed) ? json({ error: 'session_id must be a UUID' }, 400) : json({ error: 'Unauthorized' }, 401)
  }
  const startedAt = clampStartedAt(url.searchParams.get('started'), Date.now())

  const reportId = reportParam(url.searchParams.get('report'))
  if (!reportId && url.searchParams.has('report')) {
    return (await confirmed) ? json({ error: 'report must be a UUID' }, 400) : json({ error: 'Unauthorized' }, 401)
  }

  const linked = linkedAccountsEnabled()
  const [positionsResult, interactionsResult, scope, reportResult] = await Promise.all([
    verified.then(() => allRows<QueueRow>((from, to) =>
      ownedPositions(userId, TRAINING_QUEUE_COLUMNS, linked ? `account_id, ${TRAINING_QUEUE_GAME_COLUMNS}` : TRAINING_QUEUE_GAME_COLUMNS)
        .eq('games.game_analyses.user_id', userId)
        .order('created_at', { ascending: false })
        .order('root_ply', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
        .returns<QueueRow[]>()
    )).catch(() => ({ data: [] as QueueRow[], error: { message: 'not confirmed, or threw' } })),
    allRows<InteractionRow>((from, to) =>
      supabase
        .from('interactions')
        .select('position_id, session_id, chosen_move, correct, presentation_index, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to)
        .returns<InteractionRow[]>()
    ),
    accountScope(supabase, userId).catch((err) => {
      console.error('[training/next] linked accounts:', err)
      return null
    }),
    reportId
      ? supabase.from('batch_reports').select('game_ids').eq('id', reportId).eq('user_id', userId).maybeSingle<{ game_ids: string[] | null }>()
      : null,
  ])
  if (!(await confirmed)) return json({ error: 'Unauthorized' }, 401)

  if (positionsResult.error || interactionsResult.error || scope === null || reportResult?.error) {
    return json({ error: 'Lookup failed' }, 500)
  }

  const accountId = reportId ? undefined : scopeAccountId(scope)
  const pool = (positionsResult.data ?? [])
    .filter(row => accountId === undefined || (accountId !== null && one(row.games)?.account_id === accountId))
    .map(fromQueueSelectRow)
  const selected = reportId ? inReport(pool, reportResult?.data?.game_ids ?? []) : pool

  const queries = preTerminalQueries(preTerminalLookups(selected))
  const interactions = (interactionsResult.data ?? []).map(i => ({
    position_id: i.position_id,
    session_id: i.session_id,
    chosen_move: i.chosen_move,
    correct: i.correct,
    presentation_index: i.presentation_index,
    at: Date.parse(i.created_at),
  }))
  const humanOrder = trainingHumanOrderEnabled()
  const pools = trainingPoolsEnabled()
  const plainOptions = {
    reasonGate: reasonGateEnabled('live'),
    standaloneBlunders: standaloneBlunderPositionsEnabled(),
    report: reportId !== null,
  }
  const priorMove = (row: NextStepRow | undefined) => row && row.root_ply > 1
    ? Promise.resolve(supabase.from('moves')
        .select('game_id, ply_number, fen_before, san')
        .eq('game_id', row.game_id)
        .eq('ply_number', row.root_ply - 1))
    : null
  let guess: { id: string; read: ReturnType<typeof priorMove> } | null = null
  if (queries.length > 0 && !humanOrder && !pools) {
    const likely = nextStepBody(selected, interactions, sessionId, startedAt, plainOptions)
    if ('position' in likely) {
      const id = likely.position.position_id
      guess = { id, read: priorMove(selected.find(r => r.id === id)) }
      guess.read?.catch(() => undefined)
    }
  }
  let rows = selected
  if (queries.length > 0) {
    const results = await Promise.all(
      queries.map(q =>
        supabase
          .from('moves')
          .select('game_id, ply_number, eval_before')
          .in('game_id', q.gameIds)
          .in('ply_number', q.plies)
          .returns<MoveEvalRow[]>()
      )
    )
    for (const r of results) {
      if (r.error) console.error('[training/next] pre-terminal eval lookup failed:', r.error.message)
    }
    rows = withPreTerminalEvals(selected, results.flatMap(r => (r.error ? [] : r.data ?? [])))
  }

  let humanScores: ReturnType<typeof rootScores> | undefined
  let scoresRead: Set<string> | undefined
  if (humanOrder || pools) {
    const lookups = rootScoreLookups(rows)
    const queries = gamesByPliesQueries(lookups.gameIds, lookups.plies)
    try {
      const reader = queries.length ? createServiceClient() : supabase
      const results = await Promise.all(
        queries.map(q =>
          reader
            .from('moves')
            .select(ROOT_SCORE_MOVE_SELECT)
            .eq('games.user_id', userId)
            .in('game_id', q.gameIds)
            .in('ply_number', q.plies)
            .returns<RootMoveScoreRow[]>()
        )
      )
      for (const r of results) {
        if (r.error) console.error('[training/next] root score lookup failed:', r.error.message)
      }
      humanScores = rootScores(rows, results.flatMap(r => (r.error ? [] : r.data ?? [])))
      const earlyOnly = pools && rows.length > 0 && queries.length === 0
      const tableAvailable = earlyOnly
        ? !(await supabase.from('move_human_scores').select('move_id').limit(0)).error
        : results.some(r => !r.error)
      scoresRead = readPositions(rows, queries.map((q, i) => ({ ...q, ok: !results[i].error })), tableAvailable)
    } catch {
      console.error('[training/next] root score reader unavailable')
    }
  }

  const options = {
    ...plainOptions,
    humanScores,
    scoresRead,
    humanOrder,
    pools,
  }
  const split = newItemPools(rows, interactions, sessionId, startedAt, options)
  if (split) {
    console.info(`[training/next] new roots: ${split.training.length} measured, ${split.neither.length} unscored, ${split.legacy.length} unread`)
  }
  const body = nextStepBody(rows, interactions, sessionId, startedAt, options)
  if ('position' in body) {
    const row = rows.find(candidate => candidate.id === body.position.position_id)
    if (!row || row.root_ply <= 1) return json(body)
    const { data, error } = (await (guess?.id === row.id && guess.read ? guess.read : priorMove(row)))!
    const prior = !error && data?.find(move => move.game_id === row.game_id && move.ply_number === row.root_ply - 1)
    const context = prior ? previousMove(body.position.fen, prior) : null
    return json(context ? { position: { ...body.position, previous_move: context } } : body)
  }
  if (!interactions.some(i => i.session_id === sessionId)) return json(body)

  const { data: games, error: gamesError } = await allRows<SummaryGame>((from, to) =>
    onAccount(supabase.from('games').select('id, played_at, result').eq('user_id', userId), accountId)
      .order('played_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to)
      .returns<SummaryGame[]>()
  )
  if (gamesError) return json(body)

  return json({ ...body, summary: sessionSummary(rows, interactions, sessionId, games ?? [], Date.now(), options) })
}
